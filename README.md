# 工业革命：伯明翰（Brass: Birmingham）· 网页版

基于官方规则书（v2018.11）与实体组件数据实现的 1-4 人可线上游玩的桌游网页应用。
**注意：本实现为爱好者自制，美术与文字均为原创占位素材，不包含任何官方素材。**

## 功能一览

- **三种模式**
  - 单人：1 名真人 + AI 补足（2-4 人局）
  - 本地热座：2-4 人共用一台设备，视角自动跟随当前玩家
  - 线上房间：创建/加入 5 位房间码，支持断线重连（刷新页面用同一 ID 重新加入）
- **完整规则引擎**（服务端权威校验）
  - 六种行动：建造 / 网络 / 开发 / 出售 / 贷款 / 侦察（+ 跳过）
  - 运河时代 → 铁路时代、时代末计分、1 级建筑移除、商人啤酒重置、弃牌堆重洗
  - 市场系统：煤（14 格 £1-7）、铁（10 格 £1-5）、商人啤酒；空市价 £8/£6
  - 收入轨（-10 ～ 30 级，贷款 -3 级）、回合行动顺序按花费排序、终局计分与平局规则
- **交互式 SVG 版图**：城市/槽位/连线/商人/农场，合法目标高亮、悬停提示
- **日志与回放**：完整行动日志 + 逐步回放（本地与线上均可）

## 快速开始

环境要求：Node.js ≥ 18

```bash
npm install
npm run build        # 构建 core / server / web
npm run dev          # 同时启动 server(:3001) 与 vite dev(:5173)
```

打开 http://localhost:5173 即可游玩（生产模式：`npm start` 后访问 http://localhost:3001）。

其他命令：

```bash
npm test             # 运行核心规则引擎测试（45 个用例，含数据完整性校验与 2/3/4 人 AI 完整对局模拟）
npm run test:watch   # 监听模式
npm run build:core   # 仅构建规则引擎
npm run build:web    # 仅构建前端
npm run dev:server   # 仅启动服务器
npm run dev:web      # 仅启动前端开发服务器
```

## 技术栈

| 层 | 技术 |
| --- | --- |
| 规则引擎 | TypeScript 纯函数库（@brass/core），零依赖，服务端/客户端共用 |
| 前端 | React 18 + TypeScript + Vite + Zustand + TailwindCSS + 自研 SVG 版图 |
| 后端 | Node.js + Express + Socket.IO |
| 持久化 | JSON 文件（data/rooms.json，可替换为 SQLite；接口已隔离） |
| 测试 | Vitest（引擎单测 + 全 AI 对局模拟） |

## 目录结构

```
auto_BB/
├── package.json                  # npm workspaces 根
├── packages/
│   ├── core/                     # 规则引擎（纯 TS，可独立测试/复用）
│   │   ├── src/
│   │   │   ├── types.ts          # 全部核心类型
│   │   │   ├── state.ts          # 游戏创建、连通性、网络、资源、卡牌
│   │   │   ├── actions.ts        # 六种行动 + 跳过的校验与结算
│   │   │   ├── engine.ts         # 回合/轮次/时代推进、计分、终局
│   │   │   ├── ai.ts             # 贪婪启发式 AI
│   │   │   ├── rng.ts            # 可复现随机
│   │   │   └── data/             # 城市/连线/建筑数值/牌库/市场/收入轨
│   │   └── test/                 # 31 个 Vitest 用例
│   ├── server/                   # Express + Socket.IO 房间服务
│   │   └── src/
│   │       ├── index.ts          # HTTP + Socket 事件、AI 自动回合
│   │       ├── rooms.ts          # 房间/玩家/准备/重连/开局
│   │       └── persistence.ts    # 房间持久化（JSON，可换 SQLite）
│   └── web/                      # React 前端
│       └── src/
│           ├── store/gameStore.ts       # Zustand 全局状态 + 交互状态机
│           ├── net/connection.ts        # 本地/在线连接抽象
│           └── components/              # 版图/手牌/面板/行动栏/日志/弹窗
└── data/                        # 运行时生成：房间持久化
```

详细设计见 [DESIGN.md](./DESIGN.md)；完整规则数据（城市/连线/槽位/市场/牌库/回合流程/收入与 VP 结算）见 [RULES.md](./RULES.md)。

## 验收对照

- [x] 2 人 / 4 人完整对局可玩（引擎测试含 2/3/4 人 AI 完整对局）
- [x] 六种行动合法校验与自动结算（市场、收入、VP、翻面、时代推进）
- [x] 非法操作提示（网络不达、资源不足、资金不足、时代限制等）
- [x] 单人 AI 可完成整局（多个随机种子测试）
- [x] 线上多人状态一致，刷新可恢复（房间持久化 + ID 重连）
