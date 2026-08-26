import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ============================================================
// Lightweight JSON persistence for rooms (SQLite can be swapped in;
// the interface is intentionally tiny).
// ============================================================

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.BRASS_DATA_DIR ?? path.resolve(__dirname, "../../../data");
const ROOMS_FILE = path.join(DATA_DIR, "rooms.json");

let writeTimer: NodeJS.Timeout | null = null;

export function saveRooms(rooms: unknown): void {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(ROOMS_FILE, JSON.stringify(rooms, null, 2), "utf8");
    } catch (err) {
      console.error("[persistence] save failed:", err);
    }
  }, 300);
}

export function loadRooms<T>(): T {
  try {
    if (fs.existsSync(ROOMS_FILE)) {
      return JSON.parse(fs.readFileSync(ROOMS_FILE, "utf8")) as T;
    }
  } catch (err) {
    console.error("[persistence] load failed:", err);
  }
  return {} as T;
}
