import { EventEmitter } from "node:events";
import type { VetoRoom } from "@/types/db";

declare global {
  // eslint-disable-next-line no-var
  var __ggHubVetoBus: EventEmitter | undefined;
}

function getBus(): EventEmitter {
  if (!globalThis.__ggHubVetoBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalThis.__ggHubVetoBus = emitter;
  }
  return globalThis.__ggHubVetoBus;
}

export function publishVetoUpdate(room: VetoRoom): void {
  getBus().emit(`veto:${room.code}`, room);
}

export function subscribeVetoUpdates(
  code: string,
  listener: (room: VetoRoom) => void
): () => void {
  const bus = getBus();
  const channel = `veto:${code}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}
