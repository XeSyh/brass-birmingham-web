import { useEffect } from "react";
import { useGame } from "./store/gameStore";
import Lobby from "./components/Lobby";
import GameScreen from "./components/GameScreen";
import { Toasts } from "./components/Toasts";

export default function App() {
  const screen = useGame((s) => s.screen);
  useEffect(() => {
    // remember player id for reconnection
    const pid = localStorage.getItem("brass-player-id");
    if (!pid) {
      localStorage.setItem("brass-player-id", `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
    }
  }, []);
  return (
    <div className="min-h-screen bg-ink-950 text-stone-200">
      {screen === "lobby" ? <Lobby /> : <GameScreen />}
      <Toasts />
    </div>
  );
}
