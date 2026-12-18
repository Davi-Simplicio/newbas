import crypto from "node:crypto";
import type { MapEntry, VetoMode, VetoState } from "@/types/db";

export function createInitialVetoState(
  mode: VetoMode,
  poolName: VetoState["poolName"],
  teamAIds: string[] = [],
  teamBIds: string[] = []
): VetoState {
  if (mode === "premier") {
    // Premier format (Sept 2026 Rush Hour update):
    // Team A picks 1 -> Team B picks 2 -> Team A picks 1 -> Server draws 1 of 4 at random
    return {
      phase: "in_progress",
      turnTeam: "A",
      turnAction: "pick",
      remainingPicksThisTurn: 1,
      bannedMaps: [],
      pickedMaps: [],
      actions: [],
      teamAIds,
      teamBIds,
      poolName,
    };
  }

  // Classic alternating bans until 1 decider map remains
  return {
    phase: "in_progress",
    turnTeam: "A",
    turnAction: "ban",
    remainingPicksThisTurn: 1,
    bannedMaps: [],
    pickedMaps: [],
    actions: [],
    teamAIds,
    teamBIds,
    poolName,
  };
}

export function applyVetoAction(
  mode: VetoMode,
  mapPool: MapEntry[],
  state: VetoState,
  mapSlug: string,
  actorName?: string
): { state: VetoState; deciderMap: string | null } {
  if (state.phase === "completed" || !state.turnTeam || !state.turnAction) {
    throw new Error("Veto is already completed.");
  }

  const validMap = mapPool.find((m) => m.slug === mapSlug);
  if (!validMap) {
    throw new Error(`Map '${mapSlug}' is not in this room's map pool.`);
  }

  if (state.bannedMaps.includes(mapSlug) || state.pickedMaps.includes(mapSlug)) {
    throw new Error(`Map '${mapSlug}' has already been acted on.`);
  }

  const next: VetoState = {
    ...state,
    bannedMaps: [...state.bannedMaps],
    pickedMaps: [...state.pickedMaps],
    actions: [...state.actions],
  };

  const now = new Date().toISOString();

  if (mode === "classic") {
    next.bannedMaps.push(mapSlug);
    next.actions.push({
      step: next.actions.length + 1,
      team: state.turnTeam,
      type: "ban",
      mapSlug,
      actorName,
      timestamp: now,
    });

    const remaining = mapPool.filter((m) => !next.bannedMaps.includes(m.slug));
    if (remaining.length <= 1) {
      const decider = remaining[0]?.slug ?? mapSlug;
      next.phase = "completed";
      next.turnTeam = null;
      next.turnAction = null;
      next.remainingPicksThisTurn = 0;
      return { state: next, deciderMap: decider };
    }

    next.turnTeam = state.turnTeam === "A" ? "B" : "A";
    next.turnAction = "ban";
    next.remainingPicksThisTurn = 1;
    return { state: next, deciderMap: null };
  }

  // Premier mode: Team A picks 1 -> Team B picks 2 -> Team A picks 1 -> Random draw from 4
  next.pickedMaps.push(mapSlug);
  next.actions.push({
    step: next.actions.length + 1,
    team: state.turnTeam,
    type: "pick",
    mapSlug,
    actorName,
    timestamp: now,
  });

  const targetPoolSize = Math.min(4, mapPool.length);

  if (next.pickedMaps.length >= targetPoolSize) {
    // Server randomly draws 1 from the 4 picked maps
    const randomIdx = crypto.randomInt(0, next.pickedMaps.length);
    const decider = next.pickedMaps[randomIdx];
    next.actions.push({
      step: next.actions.length + 1,
      team: "SERVER",
      type: "draw",
      mapSlug: decider,
      actorName: "Server Draw",
      timestamp: new Date().toISOString(),
    });
    next.phase = "completed";
    next.turnTeam = null;
    next.turnAction = null;
    next.remainingPicksThisTurn = 0;
    return { state: next, deciderMap: decider };
  }

  // Transition turn counts: 1 (A) -> 2 (B) -> 1 (A)
  if (next.pickedMaps.length === 1) {
    next.turnTeam = "B";
    next.remainingPicksThisTurn = Math.min(2, targetPoolSize - 1);
  } else if (next.pickedMaps.length === 2 && targetPoolSize >= 4) {
    next.turnTeam = "B";
    next.remainingPicksThisTurn = 1;
  } else {
    next.turnTeam = "A";
    next.remainingPicksThisTurn = 1;
  }

  next.turnAction = "pick";
  return { state: next, deciderMap: null };
}
