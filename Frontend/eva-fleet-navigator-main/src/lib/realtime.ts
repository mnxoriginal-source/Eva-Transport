/**
 * SignalR client for /hubs/eva. One connection per signed-in user, automatic reconnection,
 * and a tiny pub/sub so components can listen to "message", "notification", "location", "conversationRead".
 */
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import { API_BASE_URL, getFreshToken } from "./api";

export type RealtimeEvent = "message" | "notification" | "location" | "conversationRead";
export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "reconnecting";

let connection: HubConnection | null = null;
let status: ConnectionStatus = "disconnected";
let stopped = true;
const handlers = new Map<RealtimeEvent, Set<(payload: unknown) => void>>();
const statusListeners = new Set<(s: ConnectionStatus) => void>();

function setStatus(s: ConnectionStatus) {
  status = s;
  statusListeners.forEach((l) => l(s));
}

function dispatch(event: RealtimeEvent, payload: unknown) {
  handlers.get(event)?.forEach((h) => {
    try {
      h(payload);
    } catch (e) {
      console.error("Realtime handler failed", e);
    }
  });
}

export async function startRealtime() {
  if (connection) return;
  stopped = false;
  connection = new HubConnectionBuilder()
    .withUrl(`${API_BASE_URL}/hubs/eva`, { accessTokenFactory: () => getFreshToken() })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(LogLevel.Warning)
    .build();

  (["message", "notification", "location", "conversationRead"] as RealtimeEvent[]).forEach((ev) =>
    connection!.on(ev, (payload) => dispatch(ev, payload)),
  );
  connection.onreconnecting(() => setStatus("reconnecting"));
  connection.onreconnected(() => setStatus("connected"));
  connection.onclose(() => {
    setStatus("disconnected");
    // Automatic reconnect gave up (e.g. server restart): keep retrying while signed in.
    if (!stopped) setTimeout(() => connect(), 15_000);
  });
  await connect();
}

async function connect() {
  if (!connection || stopped || connection.state !== HubConnectionState.Disconnected) return;
  setStatus("connecting");
  try {
    await connection.start();
    setStatus("connected");
  } catch {
    setStatus("disconnected");
    if (!stopped) setTimeout(() => connect(), 5_000);
  }
}

export async function stopRealtime() {
  stopped = true;
  const c = connection;
  connection = null;
  if (c) await c.stop().catch(() => undefined);
  setStatus("disconnected");
}

export function onRealtime<T = unknown>(event: RealtimeEvent, handler: (payload: T) => void) {
  if (!handlers.has(event)) handlers.set(event, new Set());
  const set = handlers.get(event)!;
  const h = handler as (p: unknown) => void;
  set.add(h);
  return () => { set.delete(h); };
}

export function onRealtimeStatus(listener: (s: ConnectionStatus) => void) {
  statusListeners.add(listener);
  listener(status);
  return () => { statusListeners.delete(listener); };
}

/** Sends a chat message through the hub (persisted server-side before broadcast). */
export async function hubSendMessage(conversationId: number, content: string) {
  if (!connection || connection.state !== HubConnectionState.Connected) return null;
  return connection.invoke("SendMessage", conversationId, content);
}
