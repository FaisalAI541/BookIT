import { Client, ReconnectionTimeMode } from "@stomp/stompjs";
import type { SeatMap } from "./types";

export function socketUrl(api: string, origin: string) {
  const url = new URL(api + "/ws/seats", origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.href;
}

// Serialize reads so a slow response never overwrites a newer map. Coalesce
// changes received during a read into one follow-up request.
export function seatReader(
  fetchMap: (signal: AbortSignal) => Promise<SeatMap>,
  update: (map: SeatMap) => void,
  failed: () => void,
  visible: () => boolean,
) {
  let stopped = false;
  let pending = false;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let current: AbortController | undefined;

  function scheduleExpiry(delay?: number | null) {
    clearTimeout(expiry);
    if (delay != null) expiry = setTimeout(refresh, Math.max(0, delay) + 50);
  }

  async function refresh() {
    if (stopped || !visible()) return;
    if (current) {
      pending = true;
      return;
    }
    current = new AbortController();
    const request = current;
    const timeout = setTimeout(() => request.abort(), 10000);
    try {
      const next = await fetchMap(request.signal);
      if (stopped) return;
      update(next);
      scheduleExpiry(next.nextExpiryInMs);
    } catch {
      if (!stopped) failed();
    } finally {
      clearTimeout(timeout);
      current = undefined;
      if (pending) {
        pending = false;
        void refresh();
      }
    }
  }

  return {
    refresh,
    scheduleExpiry,
    stop() {
      stopped = true;
      clearTimeout(expiry);
      current?.abort();
    },
  };
}

export function watchSeats(api: string, eventId: string, reader: ReturnType<typeof seatReader>,
                           onLive: (connected: boolean) => void) {
  let active = true;
  const {refresh} = reader;
  // Reconcile missed Pub/Sub messages, including changes during a disconnect.
  const poll = setInterval(refresh, 15000);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("online", refresh);
  const client = new Client({
    brokerURL: socketUrl(api, window.location.origin),
    connectionTimeout: 8000,
    reconnectDelay: 1000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    maxReconnectDelay: 15000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    discardWebsocketOnCommFailure: true,
    onConnect: () => {
      if (!active) return;
      client.subscribe(`/topic/events/${eventId}/seats`, () => void refresh());
      onLive(true);
      void refresh();
    },
    onWebSocketClose: () => { if (active) onLive(false); },
  });
  if (typeof WebSocket !== "undefined") client.activate();
  return () => {
    active = false;
    reader.stop();
    clearInterval(poll);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("online", refresh);
    void client.deactivate({force: true});
  };
}
