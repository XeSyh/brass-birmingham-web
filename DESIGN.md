# 设计文档：工业革命：伯明翰 网页版

## 1. 总体架构

三包单仓库（npm workspaces），规则引擎与 UI/网络完全解耦：

```
┌─────────────────────────────┐
│  packages/web (React 18)    │  交互：SVG 版图、手牌、行动栏、日志、回放
│  Zustand store + 连接抽象    │  ├─ LocalGameConnection（单人/热座，引擎跑在浏览器）
│                             │  └─ OnlineGameConnection（Socket.IO，引擎跑在服务器）
└──────────────┬──────────────┘
               │ @brass/core（纯 TS，零依赖）
┌──────────────▼──────────────┐
│  packages/server             │  Express + Socket.IO 房间
│  rooms.ts / persistence.ts   │  权威校验：所有行动经 performAction 后在服务端执行
└─────────────────────────────┘
```

- **权威性**：线上模式下服务器对每个行动重新校验（同一引擎），客户端只发意图（ActionPayload），杜绝作弊。
- **本地模式**：单人/热座直接调用同一引擎，行为一致。
- **可复现**：`createGame({seed})` 使用 mulberry32 可复现随机。

## 2. 核心数据模型

所有模型定义在 `packages/core/src/types.ts`，字段与官方组件一一对应。

### GameState（一局游戏的完整状态）
```ts
interface GameState {
  players: PlayerState[];          // 按座位 0..n-1
  playerCount: number;
  era: "canal" | "rail";
  round: number;                   // 轮次（每时代 8/9/10 轮）
  turnOrder: number[];             // 当前轮的行动顺序（开局随机；此后按本轮花费升序）
  currentPlayer: number;           // turnOrder 下标
  actionsTaken: number;            // 本回合已用行动（首轮 1 个，其余 2 个）
  phase: "playing" | "finished";
  deck: Card[];                    // 抽牌堆（栈顶在末尾）
  discard: Card[];                 // 公共弃牌堆
  wildLocationPile: Card[];        // 万能地点牌区（4 张，不入弃牌堆）
  wildIndustryPile: Card[];        // 万能行业牌区（4 张）
  cities: Record<string, CityState>;      // 20 座城市 × 槽位
  routes: Record<string, RouteState>;     // 39 条线路（运河线/铁路线）
  farms: Record<string, FarmState>;       // 2 个农场啤酒厂
  merchants: MerchantSlotState[];         // 在局商人槽位（含随机收购类型与啤酒）
  coalMarket: MarketRow;           // 14 格 £1-7
  ironMarket: MarketRow;           // 10 格 £1-5
  log: LogEntry[];
  seq: number;
  winnerIds?: number[];            // 终局（平局可多人）
  finalScores?: FinalScoreEntry[]; // 计分明细（连线/建筑/收入/金钱）
}
```

### PlayerState
```ts
interface PlayerState {
  id: number; name: string; color: string; isAI: boolean; seat: number;
  money: number;          // 起始 £17
  incomeSpace: number;    // 收入轨位置 0..99（等级 -10..30，贷款 -3 级）
  vp: number;
  hand: Card[];           // 手牌（上限 8）
  discard: Card[];        // 个人弃牌堆（时代末洗入新牌库）
  tiles: Record<IndustryType, PlayerTile[]>; // 6 个行业牌堆（实体数量：煤7/铁4/棉11/制造11/陶5/啤7）
  spent: number;          // 本轮回合行动顺序依据（花费升序）
  linksLeft: number;      // 14 条连线牌（运河时代末回收复用）
}
```

### 版图静态数据（data/board.ts）
- 20 城市（含 5 大区域色，决定 2/3 人局删牌），每个城市有 1-4 个槽位，槽位为单图标或双图标。
- 39 条线路，每条标有可用运河线/铁路线（部分线路仅运河或仅铁路）。
- 5 个商人地点（什鲁斯伯里/格洛斯特/牛津/沃灵顿/诺丁汉），槽位按人数启用；商人牌随机洗入槽位，类型含 blank/any/棉/制造/陶。
- 2 个农场啤酒厂（北方经坎诺克-北方线、南方挂于基德明斯特-伍斯特线）。

### 建筑数值（data/industries.ts）
24 种建筑牌型（6 行业 × 等级），字段：`cost / coalCost / ironCost / beerCost / vp / income / linkVP / cubes / canalEra / railEra / developable / count`。
数值来源：官方规则书 + 实体组件数据交叉验证（TTS 模组与 Steam 数字版数据一致）。

### 行动模型（ActionPayload）
所有行动参数化、可序列化、可校验：

```ts
type ActionPayload =
  | { type: "build";   cardId; cityId; industry }              // 建造
  | { type: "network"; cardId; routeId; secondRouteId? }       // 网络（双铁路）
  | { type: "develop"; cardId; industries: IndustryType[] }    // 开发 1-2 个
  | { type: "sell";    cardId; plan: SellPlanEntry[] }         // 出售（可多建筑）
  | { type: "loan";    cardId }                                // 贷款
  | { type: "scout";   cardId; extraCardIds }                  // 侦察（弃3换2万能）
  | { type: "pass";    cardId }                                // 跳过
```

## 3. 规则引擎要点

### 合法性校验（服务端权威）
每个行动先 `validate`（纯函数，不修改状态）再 `resolve`（执行）。校验项包括：
- 行动顺序 / 行动次数 / 手牌存在性
- 建造：网络要求（地点牌/万能地点牌豁免；板上一无所有时行业牌豁免）、槽位图标与单图标优先、运河时代每城 1 建筑、时代限制（1 级牌铁路时代不可建，陶器 1 级除外）、覆盖规则（己方任意覆盖同行业高等级；对手仅煤/铁且全场无该资源方块）
- 网络：线路时代可用性、与己方网络相邻（首块豁免）、资源（铁路耗煤、双铁路 +1 啤酒且必须来自啤酒厂）、连线牌余量
- 开发：灯泡陶器不可开发、1-2 个、铁消耗
- 出售：与收购该行业的商人连通、啤酒来源（己方啤酒厂任意 / 他人啤酒厂需连通 / 所售商人的啤酒，消耗商人啤酒获得地点奖励）
- 贷款：收入不低于 -10；侦察：手牌无万能牌

### 资源结算
- **煤**：优先从「与消耗点连通、距离最近」的未翻面煤矿免费取；否则从市场买（需与任一商人连通），最便宜优先；空市 £8/个。
- **铁**：任意未翻面铁厂免费取（无需连通）；否则市场购买（无需连通）；空市 £6/个。
- **啤酒**：出售时消耗（通常 1 桶/建筑）；啤酒厂在运河时代产出 1 桶、铁路时代 2 桶；生产型建筑（煤/铁/啤）在最后一个资源被取走时翻面并 +收入。
- **市场**：煤 14 格、铁 10 格；新建煤矿/铁厂时方块优先填入最贵空格并立即收款；全部售出立即翻面。

### 回合与时代
- 每回合 2 行动（运河时代第 1 轮 1 行动）；每个行动弃 1 张牌；回合末补牌至 8。
- 轮末：按花费升序重排行动顺序（平局保持原序）→ 领取收入（负收入需支付，可半价变卖版图建筑，仍不足扣 VP）→ 时代检查。
- 时代结束条件：牌库与所有玩家手牌同时耗尽（结束时该轮完成）。
- 运河时代末：连线计分（每条连线 = 相邻地点中连线图标之和，商人 = 2）→ 翻面建筑计 VP → 移除全部连线与全部 1 级建筑 → 商人啤酒补满 → 弃牌堆洗为新牌库 → 每人补 8 张。
- 终局（铁路时代末）：同运河时代计分，不再补牌；胜者 = VP 最高，平局依次比收入、金钱。

## 4. AI（greedy + ε-greedy）

`aiChooseAction` 枚举全部合法行动并打分：
- 建造：收入/VP/连线图标/产出价值 − 成本；生产型（煤/铁）运河时代加权；可售型按啤酒与商人可达性调整
- 网络：新地点数 × 5 + 商人/煤源可达性 − 成本；双铁路附带啤酒校验
- 出售：收入 + VP + 商人奖励（自动选择最优商人啤酒）
- 开发：考虑「最低级副本数量」（需全部移除才解锁下一级），时代锁定的 1 级牌加权
- 贷款/侦察/跳过：按资金、手牌质量阈值触发
- 8% 概率在 Top-3 中随机选择；行动失败自动降级为跳过（保证永不卡死）

## 5. 服务器与联机

- 房间：5 位码；单人局建房即填满 AI；线上/热座建房后真人加入，开局时未满座位自动补 AI。
- 事件：`createRoom / joinRoom / setReady / startGame / action / leaveRoom`；服务器广播 `room` 与 `state`（完整 GameState）。
- AI 自动回合：服务端在真人行动后预览 AI 回合（克隆状态），逐行动播放（500ms 间隔）并广播。
- 重连：客户端本地保存 playerId，断线后重新 joinRoom 回到原座位；服务器向重连者补发当前状态。
- 持久化：房间 JSON 落盘（data/rooms.json，300ms 防抖）；`persistence.ts` 接口可无缝替换为 SQLite。

## 6. 测试

`packages/core/test`（31 用例）：
- setup：开局资产/市场/牌库/建筑数量/收入轨/版图完整性
- actions：建造网络限制与豁免、同城限制、煤生产、1 级时代限制、贷款、侦察、轮末顺序、网络相邻
- rules：出售全流程（翻面/收入/啤酒）、覆盖（己方/对手煤资源限制）、连线计分数学、翻面计分、贷款下限
- fullgame：2/3/4 人 AI 完整对局（多种子）、AI 行动 100% 合法、计分一致性、时代切换

## 7. 已知简化（与实体版差异）

- 版图为自制 SVG，城市坐标/连线为简化布局（城市与线路集合按实体版数据）。
- 2/3 人局的行业牌与双行业牌数量按社区整理数据（牌库总数 64 与实体一致）。
- 收入轨「等级」采用实体版 0-99 格映射（每级 2-4 格不等）；贷款 -3 级。
- 回放为客户端状态快照（上限 400 步）。
