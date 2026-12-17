import { ref, shallowRef } from "vue";

const webSocketBase = "wss://api.lanyard.rest/socket";

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30000;
const DEFAULT_HEARTBEAT_MS = 30000;

/**
 * Live Lanyard presence over a WebSocket. Client-only (needs `WebSocket`).
 * Reconnects with exponential backoff until `dispose()` is called.
 */
export default function Lanyard(userId: string | string[]) {
  if (userId === undefined) throw new Error("Missing `userId` option.");

  const socket = shallowRef<WebSocket | null>(null);
  const lanyardData = ref<ActivityData>();

  const key = Array.isArray(userId) ? "subscribe_to_ids" : "subscribe_to_id";

  let stopped = false;
  let attempts = 0;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  function clearHeartbeat() {
    if (heartbeat !== undefined) clearInterval(heartbeat);
    heartbeat = undefined;
  }

  function startHeartbeat(ws: WebSocket, intervalMs: number) {
    clearHeartbeat();
    heartbeat = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ op: 3 }));
    }, intervalMs);
  }

  function scheduleReconnect() {
    if (stopped || reconnectTimer !== undefined) return;

    const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** attempts);
    attempts += 1;

    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined;
      connect();
    }, delay);
  }

  function connect() {
    if (stopped) return;

    const ws = new WebSocket(webSocketBase);
    socket.value = ws;

    ws.addEventListener("open", () => {
      // Subscribe to ID(s)
      ws.send(JSON.stringify({ op: 2, d: { [key]: userId } }));
    });

    ws.addEventListener("message", ({ data }: MessageEvent) => {
      let message: { op?: number; d?: unknown };

      try {
        message = JSON.parse(String(data));
      } catch {
        return;
      }

      // op 1 = Hello: tells us how often to heartbeat.
      if (message.op === 1) {
        const interval = Number((message.d as { heartbeat_interval?: number } | undefined)?.heartbeat_interval);
        startHeartbeat(ws, Number.isFinite(interval) && interval > 0 ? interval : DEFAULT_HEARTBEAT_MS);
      }

      // op 0 = Event (INIT_STATE / PRESENCE_UPDATE).
      if (message.op === 0) {
        attempts = 0;
        lanyardData.value = message.d as ActivityData;
      }
    });

    ws.addEventListener("close", () => {
      if (socket.value === ws) clearHeartbeat();
      scheduleReconnect();
    });
  }

  /** Stops the socket for good: no heartbeat, no reconnect. */
  function dispose() {
    stopped = true;
    clearHeartbeat();

    if (reconnectTimer !== undefined) clearTimeout(reconnectTimer);
    reconnectTimer = undefined;

    const ws = socket.value;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
  }

  connect();

  return { socket, data: lanyardData, dispose };
}
export type Snowflake = `${bigint}`;
export interface ActivityData {
  spotify: Spotify | null;
  kv: Record<string, string>;
  listening_to_spotify: boolean;
  discord_user: DiscordUser;
  discord_status: "online" | "idle" | "dnd" | "offline";
  activities: Activity[];
  active_on_discord_web: boolean;
  active_on_discord_mobile: boolean;
  active_on_discord_desktop: boolean;
}

export interface Spotify {
  track_id: string | null;
  timestamps: Timestamps;
  song: string;
  artist: string;
  album_art_url: string | null;
  album: string;
}

export interface Timestamps {
  start: number;
  end: number;
}

export interface DiscordUser {
  username: string;
  public_flags: number;
  id: Snowflake;
  global_name: string | null;
  /**
   * @deprecated Use global_name instead.
   */
  display_name: string | null;
  discriminator: string;
  bot: boolean;
  avatar_decoration_data: {
    asset: string;
    sku_id: bigint;
  } | null;
  avatar: string | null;
}

export interface Profile {
  id: Snowflake;
  username: string;
  global_name: string | null;
  avatar: string | null;
  avatar_decoration_data: {
    asset: string;
    sku_id: bigint;
  } | null;
  discriminator: string;
  public_flags: number;
  flags: number;
  banner: string;
  banner_color: string;
  accent_color: number;
  bio: string;
}

export interface Activity {
  type: number;
  state: string;
  name: string;
  id: string;
  emoji?: Emoji;
  created_at: number;
  timestamps?: Timestamps;
  sync_id?: string;
  session_id?: string;
  party?: Party;
  flags?: number;
  details?: string;
  assets?: Assets;
  application_id: string;
  buttons: string[];
}

export interface Emoji {
  name: string;
  id: Snowflake;
  animated: boolean;
}

export interface Party {
  size: [number, number];
  id: string;
}

export interface Assets {
  small_text: string;
  small_image: string;
  large_text: string;
  large_image: string;
}
