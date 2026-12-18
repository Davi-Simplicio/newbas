import { ordinal, predictWin, rate, rating } from "openskill";

export interface BalanceCandidate {
  id: string;
  nickname: string;
  mu: number;
  sigma: number;
}

export interface TeamSplit {
  teamA: BalanceCandidate[];
  teamB: BalanceCandidate[];
  winProbA: number;
  winProbB: number;
  fairnessScore: number; // Closer to 1.0 is fairer
  repeatPairsCount: number;
  avgMuA: number;
  avgMuB: number;
}

export const SEED_TIERS = {
  low: { label: "Low Tier", mu: 18.0, sigma: 8.333 },
  mid: { label: "Mid Tier", mu: 25.0, sigma: 8.333 },
  high: { label: "High Tier", mu: 32.0, sigma: 8.333 },
} as const;

export function getDisplayOrdinal(mu: number, sigma: number): number {
  return Number(ordinal(rating({ mu, sigma })).toFixed(2));
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function countRepeatPairs(team: BalanceCandidate[], recentPairs: Set<string>): number {
  let repeats = 0;
  for (let i = 0; i < team.length; i++) {
    for (let j = i + 1; j < team.length; j++) {
      if (recentPairs.has(pairKey(team[i].id, team[j].id))) {
        repeats++;
      }
    }
  }
  return repeats;
}

/**
 * Brute-force split evaluator for friend-sized lobbies (up to 14 players).
 * Supports both even lobbies (5v5, 4v4) and uneven lobbies (5v4, 4v3, etc.).
 * - 5v5 (10 players): C(10,5)/2 = 126 unique splits
 * - 5v4 (9 players):  C(9,5)    = 126 unique splits
 * - 4v4 (8 players):  C(8,4)/2  = 35 unique splits
 * - 4v3 (7 players):  C(7,4)    = 35 unique splits
 */
export function evaluateBalancedSplits(
  players: BalanceCandidate[],
  recentTeammatePairs: Array<[string, string]> = [],
  options?: { topN?: number; repeatPenalty?: number }
): TeamSplit[] {
  const n = players.length;
  if (n < 2) {
    throw new Error("Select at least 2 players to balance teams.");
  }
  if (n > 14) {
    throw new Error("Brute-force balancer supports up to 14 players.");
  }

  const teamASize = Math.ceil(n / 2);
  const teamBSize = Math.floor(n / 2);
  const isEven = teamASize === teamBSize;
  const topN = options?.topN ?? 3;
  const repeatPenalty = options?.repeatPenalty ?? 0.015;

  const recentSet = new Set<string>(
    recentTeammatePairs.map(([a, b]) => pairKey(a, b))
  );

  const splits: TeamSplit[] = [];

  function recordSplit(teamA: BalanceCandidate[], teamB: BalanceCandidate[]) {
    const ratingsA = teamA.map((p) => rating({ mu: p.mu, sigma: p.sigma }));
    const ratingsB = teamB.map((p) => rating({ mu: p.mu, sigma: p.sigma }));
    const [winProbA, winProbB] = predictWin([ratingsA, ratingsB]);

    const repeatPairsCount =
      countRepeatPairs(teamA, recentSet) + countRepeatPairs(teamB, recentSet);

    const balanceDelta = Math.abs(winProbA - 0.5);
    const fairnessScore = Math.max(
      0,
      1 - balanceDelta * 2 - repeatPairsCount * repeatPenalty
    );

    const avgMuA = teamA.reduce((s, p) => s + p.mu, 0) / teamA.length;
    const avgMuB = teamB.reduce((s, p) => s + p.mu, 0) / teamB.length;

    splits.push({
      teamA,
      teamB,
      winProbA,
      winProbB,
      fairnessScore,
      repeatPairsCount,
      avgMuA,
      avgMuB,
    });
  }

  if (isEven) {
    // Fix players[0] on Team A to avoid mirror-image duplicate splits
    const fixed = players[0];
    const rest = players.slice(1);
    const chosenIndices: number[] = [];

    function combineEven(startIdx: number, needed: number) {
      if (needed === 0) {
        const chosenSet = new Set(chosenIndices);
        const teamA: BalanceCandidate[] = [fixed];
        const teamB: BalanceCandidate[] = [];

        for (let i = 0; i < rest.length; i++) {
          if (chosenSet.has(i)) teamA.push(rest[i]);
          else teamB.push(rest[i]);
        }
        recordSplit(teamA, teamB);
        return;
      }

      for (let i = startIdx; i <= rest.length - needed; i++) {
        chosenIndices.push(i);
        combineEven(i + 1, needed - 1);
        chosenIndices.pop();
      }
    }

    combineEven(0, teamASize - 1);
  } else {
    // Uneven teams (e.g. 5v4, 4v3): Team A has the extra player, so all C(n, teamASize) splits are unique
    const chosenIndices: number[] = [];

    function combineOdd(startIdx: number, needed: number) {
      if (needed === 0) {
        const chosenSet = new Set(chosenIndices);
        const teamA: BalanceCandidate[] = [];
        const teamB: BalanceCandidate[] = [];

        for (let i = 0; i < players.length; i++) {
          if (chosenSet.has(i)) teamA.push(players[i]);
          else teamB.push(players[i]);
        }
        recordSplit(teamA, teamB);
        return;
      }

      for (let i = startIdx; i <= players.length - needed; i++) {
        chosenIndices.push(i);
        combineOdd(i + 1, needed - 1);
        chosenIndices.pop();
      }
    }

    combineOdd(0, teamASize);
  }

  splits.sort((a, b) => b.fairnessScore - a.fairnessScore);
  return splits.slice(0, topN);
}

export interface MatchRatingInput {
  playerId: string;
  mu: number;
  sigma: number;
  playWeight: number;
}

export interface MatchRatingOutput {
  playerId: string;
  mu: number;
  sigma: number;
}

/**
 * Computes new OpenSkill ratings for Team A vs Team B given final scores.
 * Supports partial-play weights for disconnects.
 */
export function computeUpdatedRatings(
  teamA: MatchRatingInput[],
  teamB: MatchRatingInput[],
  teamAScore: number,
  teamBScore: number
): { teamA: MatchRatingOutput[]; teamB: MatchRatingOutput[] } {
  const ratingsA = teamA.map((p) => rating({ mu: p.mu, sigma: p.sigma }));
  const ratingsB = teamB.map((p) => rating({ mu: p.mu, sigma: p.sigma }));
  const weightsA = teamA.map((p) => Math.max(0.1, Math.min(1.0, p.playWeight || 1.0)));
  const weightsB = teamB.map((p) => Math.max(0.1, Math.min(1.0, p.playWeight || 1.0)));

  // Lower rank = better (1 = winner, 2 = loser; [1, 1] = draw)
  let rank: [number, number];
  if (teamAScore > teamBScore) {
    rank = [1, 2];
  } else if (teamBScore > teamAScore) {
    rank = [2, 1];
  } else {
    rank = [1, 1];
  }

  const [updatedA, updatedB] = rate([ratingsA, ratingsB], {
    rank,
    weight: [weightsA, weightsB],
  });

  return {
    teamA: teamA.map((p, idx) => ({
      playerId: p.playerId,
      mu: Number(updatedA[idx].mu.toFixed(4)),
      sigma: Number(updatedA[idx].sigma.toFixed(4)),
    })),
    teamB: teamB.map((p, idx) => ({
      playerId: p.playerId,
      mu: Number(updatedB[idx].mu.toFixed(4)),
      sigma: Number(updatedB[idx].sigma.toFixed(4)),
    })),
  };
}
