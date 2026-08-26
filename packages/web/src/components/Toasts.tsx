import { useGame } from "../store/gameStore";

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="fixed top-16 right-4 z-50 space-y-2 w-80">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast-in px-4 py-2.5 rounded-md border text-sm shadow-lg ${
            t.kind === "error"
              ? "bg-red-950/95 border-red-700 text-red-200"
              : t.kind === "success"
              ? "bg-emerald-950/95 border-emerald-700 text-emerald-200"
              : "bg-ink-800/95 border-stone-700 text-stone-200"
          }`}
        >
          {t.kind === "error" ? "⚠ " : t.kind === "success" ? "✓ " : "ℹ "}
          {t.text}
        </div>
      ))}
    </div>
  );
}
