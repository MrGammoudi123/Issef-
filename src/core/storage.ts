/** Everything remembered stays on this device (localStorage). Nothing is ever sent anywhere. */
export interface Memory {
  id: string;
  kind: "quote" | "secret" | "crystal";
  text: string;
  date?: string;
}

export interface Progress {
  memories: Memory[];
  flowers: { text: string; at: number }[];
  completed: boolean;
  sound?: boolean;
}

const KEY = "issef-garden-v2";
const empty = (): Progress => ({ memories: [], flowers: [], completed: false });

export function loadProgress(): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw || typeof raw !== "object") return empty();
    return {
      memories: Array.isArray(raw.memories) ? raw.memories : [],
      flowers: Array.isArray(raw.flowers) ? raw.flowers : [],
      completed: !!raw.completed,
      sound: typeof raw.sound === "boolean" ? raw.sound : undefined,
    };
  } catch {
    return empty(); // private browsing or blocked storage: simply forget
  }
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

export function clearProgress() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}
