import { useGame, leaveGame, openReplay, startGame, setReady, openHelp } from "../store/gameStore";
import Board from "./Board";
import Hand from "./Hand";
import MarketPanel from "./MarketPanel";
import PlayerPanel from "./PlayerPanel";
import ActionBar from "./ActionBar";
import LogPanel from "./LogPanel";
import { Modals } from "./Modals";

export default function GameScreen() {
  const game = useGame((s) => s.game);
  const room = useGame((s) => s.room);
  const myPlayerId = useGame((s) => s.myPlayerId);
  const onlineConnected = useGame((s) => s.onlineConnected);
  const mySeat = useGame((s) => s.mySeat);

  if (!room) return <div className="p-10 text-stone-400">房间加载中…</div>;

  const me = room.players.find((p) => p.id === myPlayerId);
  const isHost = room.host === myPlayerId;
  const humans = room.players.filter((p) => !p.isAI);
  const allReady = humans.every((p) => p.ready);

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* top bar */}
      <header className="flex items-center gap-4 px-4 py-2 bg-ink-900/90 border-b border-stone-800">
        <div className="font-display font-black text-brass-300 tracking-wide">工业革命：伯明翰</div>
        {game && (
          <div className="flex items-center gap-3 text-sm">
            <span className={`px-2 py-0.5 rounded font-bold ${
              game.era === "canal" ? "bg-sky-900 text-sky-200" : "bg-amber-900 text-amber-200"
            }`}>
              {game.era === "canal" ? "运河时代 ⛵" : "铁路时代 🚂"}
            </span>
            <span className="text-stone-400">第 {game.round} 轮</span>
            <span className="text-stone-400">牌库 {game.deck.length}</span>
            <span className="text-stone-500 text-xs">行动 {game.actionsTaken}/{game.era === "canal" && game.round === 1 ? 1 : 2}</span>
          </div>
        )}
        <div className="flex-1" />
        {room.code !== "LOCAL" && (
          <span className="text-sm text-stone-400">
            房间 <b className="text-brass-300 tracking-widest">{room.code}</b>
            <span className={`ml-2 text-xs ${
              onlineConnected ? "text-emerald-400" : "text-red-400"
            }`}>{onlineConnected ? "● 已连接" : "● 已断开（重连中…）"}</span>
          </span>
        )}
        <button onClick={() => openReplay()} className="text-xs px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700">回放</button>
        <button onClick={() => openHelp()} className="text-xs px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700">规则</button>
        <button onClick={leaveGame} className="text-xs px-2 py-1 rounded bg-stone-800 hover:bg-red-900/60 border border-stone-700">离开</button>
      </header>

      {/* room lobby panel (before start) */}
      {!room.started && (
        <div className="flex-1 overflow-auto p-8">
          <div className="max-w-2xl mx-auto card p-6 fade-in">
            <h2 className="font-display text-2xl font-bold text-brass-200 mb-4">
              房间 {room.code} · {room.config.playerCount} 人局 · {modeLabel(room.config.mode)}
            </h2>
            <div className="space-y-2 mb-6">
              {room.players.map((p) => (
                <div key={p.id} className="flex items-center gap-3 bg-ink-900 rounded-md px-4 py-2.5">
                  <span className="w-4 h-4 rounded-full" style={{ background: p.color }} />
                  <span className="font-bold">{p.name}</span>
                  {p.isAI && <span className="text-xs text-stone-500">AI</span>}
                  {p.id === room.host && <span className="text-xs text-brass-400">房主</span>}
                  <span className="flex-1" />
                  {!p.isAI && p.id === myPlayerId && (
                    <button
                      onClick={() => setReady(!p.ready)}
                      className={`text-xs px-3 py-1 rounded font-bold ${
                        p.ready ? "bg-emerald-800 text-emerald-200" : "bg-stone-700 text-stone-300"
                      }`}
                    >
                      {p.ready ? "已准备 ✓" : "准备"}
                    </button>
                  )}
                  {!p.isAI && (
                    <span className={`text-xs ${
                      p.ready ? "text-emerald-400" : "text-stone-500"
                    }`}>{p.ready ? "已准备" : "未准备"}</span>
                  )}
                </div>
              ))}
            </div>
            {isHost ? (
              <button
                onClick={startGame}
                disabled={!allReady}
                className="w-full py-3 rounded-md bg-brass-600 hover:bg-brass-500 text-ink-950 font-bold text-lg disabled:opacity-40"
              >
                开始游戏
              </button>
            ) : (
              <p className="text-center text-stone-400 text-sm">等待房主开始游戏…</p>
            )}
            <p className="text-xs text-stone-500 mt-3 text-center">线上模式支持断线重连：刷新页面后点击「加入」并输入房间码即可回到座位。</p>
          </div>
        </div>
      )}

      {/* game */}
      {room.started && game && (
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 overflow-auto nice-scroll p-3">
            <div className="max-w-[980px] mx-auto">
              <Board />
            </div>
          </div>
          <aside className="w-[300px] shrink-0 border-l border-stone-800 flex flex-col overflow-hidden">
            <div className="overflow-auto nice-scroll flex-1 p-3 space-y-3">
              <MarketPanel />
              <div className="space-y-2">
                {game.players.map((p) => <PlayerPanel key={p.id} seat={p.id} />)}
              </div>
            </div>
            <LogPanel />
          </aside>
        </div>
      )}

      {/* bottom bar */}
      {room.started && game && (
        <div className="border-t border-stone-800 bg-ink-900/95 px-3 py-2 flex gap-3 items-stretch">
          <div className="flex flex-col justify-center min-w-[150px] text-xs text-stone-400">
            {game.phase === "playing" ? (
              <>
                <div>
                  当前回合：
                  <span className="font-bold" style={{ color: game.players[game.turnOrder[game.currentPlayer]].color }}>
                    {game.players[game.turnOrder[game.currentPlayer]].name}
                  </span>
                </div>
                {mySeat !== null && game.turnOrder[game.currentPlayer] === mySeat && (
                  <div className="text-emerald-400 font-bold mt-0.5">→ 轮到你行动</div>
                )}
              </>
            ) : (
              <div className="text-brass-300 font-bold">游戏结束</div>
            )}
          </div>
          <div className="flex-1">
            <Hand />
          </div>
          <ActionBar />
        </div>
      )}

      <Modals />
    </div>
  );
}

function modeLabel(mode: string): string {
  if (mode === "solo") return "单人·AI";
  if (mode === "hotseat") return "本地热座";
  return "线上联机";
}
