export type RankId = "noob" | "bagre" | "newba";

export interface RankDefinition {
  id: RankId;
  tier: 1 | 2 | 3;
  name: string;
  tagline: string;
  minPoints: number;
  maxPoints: number | null;
  seedPoints: number;
  seedMu: number;
  seedKey: "high" | "mid" | "low";
  accentHex: string;
  shadeHex: string;
  surfaceHex: string;
  borderHex: string;
}

export const POINTS_RULES = {
  win: 30,
  draw: 5,
  loss: -25,
  kill: 1.5,
  assist: 0.5,
  death: -1.5,
  headshot: 0.5,
} as const;

export const RANKS: RankDefinition[] = [
  {
    id: "noob",
    tier: 1,
    name: "NOOB",
    tagline: "Top of the lobby",
    minPoints: 1400,
    maxPoints: null,
    seedPoints: 1400,
    seedMu: 32,
    seedKey: "high",
    accentHex: "#C9A45C",
    shadeHex: "#8C6F38",
    surfaceHex: "#191B20",
    borderHex: "#363126",
  },
  {
    id: "bagre",
    tier: 2,
    name: "BAGRE",
    tagline: "Clutch or whiff, no in-between",
    minPoints: 1000,
    maxPoints: 1399,
    seedPoints: 1000,
    seedMu: 25,
    seedKey: "mid",
    accentHex: "#5A82A6",
    shadeHex: "#3A5A78",
    surfaceHex: "#171A1F",
    borderHex: "#26323E",
  },
  {
    id: "newba",
    tier: 3,
    name: "NEWBA",
    tagline: "Still learning the smoke lineups",
    minPoints: 0,
    maxPoints: 999,
    seedPoints: 800,
    seedMu: 18,
    seedKey: "low",
    accentHex: "#A86B4C",
    shadeHex: "#734630",
    surfaceHex: "#19181A",
    borderHex: "#362821",
  },
];

export function getSeedPointsForTier(tier: "high" | "mid" | "low" | undefined): number {
  if (tier === "high") return RANKS[0].seedPoints; // 1400
  if (tier === "low") return RANKS[2].seedPoints; // 800
  return RANKS[1].seedPoints; // 1000
}

export function getRankForPoints(points: number): RankDefinition {
  if (points >= RANKS[0].minPoints) return RANKS[0]; // #1 NOOB (1400+)
  if (points >= RANKS[1].minPoints) return RANKS[1]; // #2 BAGRE (1000–1399)
  return RANKS[2]; // #3 NEWBA (< 1000)
}

export function getRankProgress(points: number): {
  current: RankDefinition;
  next: RankDefinition | null;
  progressPct: number;
  pointsToNext: number;
  requirementText: string;
} {
  const current = getRankForPoints(points);

  if (current.id === "noob") {
    return {
      current,
      next: null,
      progressPct: 100,
      pointsToNext: 0,
      requirementText: "Top rank",
    };
  }

  const next = current.id === "bagre" ? RANKS[0] : RANKS[1];
  const floor = current.id === "bagre" ? 1000 : 0;
  const target = next.minPoints;
  const pointsToNext = Math.max(0, Math.round(target - points));
  const progressPct = Math.round(
    Math.max(0, Math.min(100, ((points - floor) / (target - floor)) * 100))
  );

  return {
    current,
    next,
    progressPct,
    pointsToNext,
    requirementText: `+${pointsToNext} PTS to ${next.name}`,
  };
}

/**
 * Calculates rank points gained or lost in a single match from result + individual stats.
 * Win +30 | Draw +5 | Loss -25 | Kill +1.5 | Assist +0.5 | Death -1.5 | HS +0.5
 */
export function computeMatchPointsDelta(input: {
  result: "W" | "L" | "D";
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  playWeight?: number;
}): number {
  const base =
    input.result === "W"
      ? POINTS_RULES.win
      : input.result === "L"
        ? POINTS_RULES.loss
        : POINTS_RULES.draw;

  const perf =
    input.kills * POINTS_RULES.kill +
    input.assists * POINTS_RULES.assist +
    input.deaths * POINTS_RULES.death +
    input.headshots * POINTS_RULES.headshot;

  const weight = Math.max(0.25, Math.min(1.0, input.playWeight ?? 1.0));
  return Math.round((base + perf) * weight);
}
