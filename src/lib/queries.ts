import crypto from "node:crypto";
import { getDb, getDefaultGame, runInTransaction } from "@/lib/db";
import { computeUpdatedRatings, getDisplayOrdinal } from "@/lib/balancer";
import { parseCs2LogLines } from "@/lib/cs2-parser";
import type {
  IngestToken,
  Match,
  MatchParticipant,
  MatchSource,
  PlayerWithStats,
  RatingDelta,
  UnmatchedPlayerEntry,
  VetoRoom,
} from "@/types/db";

export function listPlayersWithStats(includeInactive = true): PlayerWithStats[] {
  const db = getDb();
  const game = getDefaultGame();

  const whereClause = includeInactive ? "" : "WHERE p.is_active = 1";

  const rows = db
    .prepare(
      `
      SELECT
        p.id,
        p.nickname,
        p.steam_id64,
        p.discord_id,
        p.is_active,
        p.created_at,
        COALESCE(pr.mu, 25.0) AS mu,
        COALESCE(pr.sigma, 8.333) AS sigma,
        COALESCE(pr.matches_played, 0) AS matches_played,
        COALESCE(SUM(CASE WHEN m.status = 'final' AND ((mp.team = 'A' AND m.team_a_score > m.team_b_score) OR (mp.team = 'B' AND m.team_b_score > m.team_a_score)) THEN 1 ELSE 0 END), 0) AS wins,
        COALESCE(SUM(CASE WHEN m.status = 'final' AND ((mp.team = 'A' AND m.team_a_score < m.team_b_score) OR (mp.team = 'B' AND m.team_b_score < m.team_a_score)) THEN 1 ELSE 0 END), 0) AS losses,
        COALESCE(SUM(CASE WHEN m.status = 'final' AND m.team_a_score = m.team_b_score THEN 1 ELSE 0 END), 0) AS draws,
        COALESCE(SUM(CASE WHEN m.status = 'final' THEN mp.kills ELSE 0 END), 0) AS total_kills,
        COALESCE(SUM(CASE WHEN m.status = 'final' THEN mp.deaths ELSE 0 END), 0) AS total_deaths,
        COALESCE(SUM(CASE WHEN m.status = 'final' THEN mp.assists ELSE 0 END), 0) AS total_assists,
        COALESCE(SUM(CASE WHEN m.status = 'final' THEN mp.damage ELSE 0 END), 0) AS total_damage
      FROM players p
      LEFT JOIN player_ratings pr ON pr.player_id = p.id AND pr.game_id = ?
      LEFT JOIN match_participants mp ON mp.player_id = p.id
      LEFT JOIN matches m ON m.id = mp.match_id AND m.game_id = ?
      ${whereClause}
      GROUP BY p.id
      ORDER BY (COALESCE(pr.mu, 25.0) - 3.0 * COALESCE(pr.sigma, 8.333)) DESC, p.nickname ASC
    `
    )
    .all(game.id, game.id) as Array<{
    id: string;
    nickname: string;
    steam_id64: string | null;
    discord_id: string | null;
    is_active: number;
    created_at: string;
    mu: number;
    sigma: number;
    matches_played: number;
    wins: number;
    losses: number;
    draws: number;
    total_kills: number;
    total_deaths: number;
    total_assists: number;
    total_damage: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    nickname: r.nickname,
    steam_id64: r.steam_id64,
    discord_id: r.discord_id,
    is_active: Boolean(r.is_active),
    created_at: r.created_at,
    mu: Number(r.mu),
    sigma: Number(r.sigma),
    ordinal: getDisplayOrdinal(Number(r.mu), Number(r.sigma)),
    matches_played: Number(r.matches_played),
    wins: Number(r.wins),
    losses: Number(r.losses),
    draws: Number(r.draws),
    total_kills: Number(r.total_kills),
    total_deaths: Number(r.total_deaths),
    total_assists: Number(r.total_assists),
    total_damage: Number(r.total_damage),
  }));
}

export function getRecentTeammatePairs(lastMatchesCount = 2): Array<[string, string]> {
  const db = getDb();
  const game = getDefaultGame();

  const recentMatches = db
    .prepare(
      `SELECT id FROM matches WHERE game_id = ? AND status = 'final' ORDER BY played_at DESC LIMIT ?`
    )
    .all(game.id, lastMatchesCount) as Array<{ id: string }>;

  const pairs: Array<[string, string]> = [];
  for (const m of recentMatches) {
    const participants = db
      .prepare(`SELECT player_id, team FROM match_participants WHERE match_id = ?`)
      .all(m.id) as Array<{ player_id: string; team: "A" | "B" }>;

    const teamA = participants.filter((p) => p.team === "A").map((p) => p.player_id);
    const teamB = participants.filter((p) => p.team === "B").map((p) => p.player_id);

    for (const team of [teamA, teamB]) {
      for (let i = 0; i < team.length; i++) {
        for (let j = i + 1; j < team.length; j++) {
          pairs.push([team[i], team[j]]);
        }
      }
    }
  }
  return pairs;
}

export function getVetoRoomByCode(code: string): VetoRoom | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT code, game_id, mode, map_pool_json, state_json, captain_a_id, captain_b_id, decider_map, created_at
       FROM veto_rooms WHERE code = ?`
    )
    .get(code) as
    | {
        code: string;
        game_id: string;
        mode: "classic" | "premier";
        map_pool_json: string;
        state_json: string;
        captain_a_id: string | null;
        captain_b_id: string | null;
        decider_map: string | null;
        created_at: string;
      }
    | undefined;

  if (!row) return null;
  return {
    code: row.code,
    game_id: row.game_id,
    mode: row.mode,
    map_pool: JSON.parse(row.map_pool_json),
    state: JSON.parse(row.state_json),
    captain_a_id: row.captain_a_id,
    captain_b_id: row.captain_b_id,
    decider_map: row.decider_map,
    created_at: row.created_at,
  };
}

export function listRecentVetoRooms(limit = 10): VetoRoom[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT code, game_id, mode, map_pool_json, state_json, captain_a_id, captain_b_id, decider_map, created_at
       FROM veto_rooms ORDER BY created_at DESC LIMIT ?`
    )
    .all(limit) as Array<{
    code: string;
    game_id: string;
    mode: "classic" | "premier";
    map_pool_json: string;
    state_json: string;
    captain_a_id: string | null;
    captain_b_id: string | null;
    decider_map: string | null;
    created_at: string;
  }>;

  return rows.map((row) => ({
    code: row.code,
    game_id: row.game_id,
    mode: row.mode,
    map_pool: JSON.parse(row.map_pool_json),
    state: JSON.parse(row.state_json),
    captain_a_id: row.captain_a_id,
    captain_b_id: row.captain_b_id,
    decider_map: row.decider_map,
    created_at: row.created_at,
  }));
}

export function listMatches(limit = 50): Match[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, game_id, veto_room_code, map_name, team_a_score, team_b_score, source, status,
              ratings_applied, raw_log_url, unmatched_players_json, rating_deltas_json, played_at
       FROM matches
       ORDER BY played_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: string;
    game_id: string;
    veto_room_code: string | null;
    map_name: string | null;
    team_a_score: number;
    team_b_score: number;
    source: MatchSource;
    status: "live" | "pending_confirm" | "final";
    ratings_applied: number;
    raw_log_url: string | null;
    unmatched_players_json: string;
    rating_deltas_json: string;
    played_at: string;
  }>;

  return rows.map((r) => {
    const participants = db
      .prepare(
        `SELECT mp.match_id, mp.player_id, p.nickname, p.steam_id64, mp.team, mp.kills, mp.deaths, mp.assists, mp.damage, mp.play_weight
         FROM match_participants mp
         JOIN players p ON p.id = mp.player_id
         WHERE mp.match_id = ?
         ORDER BY mp.team ASC, mp.kills DESC`
      )
      .all(r.id) as unknown as MatchParticipant[];

    return {
      id: r.id,
      game_id: r.game_id,
      veto_room_code: r.veto_room_code,
      map_name: r.map_name,
      team_a_score: Number(r.team_a_score),
      team_b_score: Number(r.team_b_score),
      source: r.source,
      status: r.status,
      ratings_applied: Boolean(r.ratings_applied),
      raw_log_url: r.raw_log_url,
      unmatched_players: JSON.parse(r.unmatched_players_json || "[]"),
      rating_deltas: JSON.parse(r.rating_deltas_json || "[]"),
      played_at: r.played_at,
      participants,
    };
  });
}

export function getMatchById(id: string): Match | null {
  const db = getDb();
  const r = db
    .prepare(
      `SELECT id, game_id, veto_room_code, map_name, team_a_score, team_b_score, source, status,
              ratings_applied, raw_log_url, unmatched_players_json, rating_deltas_json, played_at
       FROM matches WHERE id = ?`
    )
    .get(id) as
    | {
        id: string;
        game_id: string;
        veto_room_code: string | null;
        map_name: string | null;
        team_a_score: number;
        team_b_score: number;
        source: MatchSource;
        status: "live" | "pending_confirm" | "final";
        ratings_applied: number;
        raw_log_url: string | null;
        unmatched_players_json: string;
        rating_deltas_json: string;
        played_at: string;
      }
    | undefined;

  if (!r) return null;

  const participants = db
    .prepare(
      `SELECT mp.match_id, mp.player_id, p.nickname, p.steam_id64, mp.team, mp.kills, mp.deaths, mp.assists, mp.damage, mp.play_weight
       FROM match_participants mp
       JOIN players p ON p.id = mp.player_id
       WHERE mp.match_id = ?
       ORDER BY mp.team ASC, mp.kills DESC`
    )
    .all(r.id) as unknown as MatchParticipant[];

  return {
    id: r.id,
    game_id: r.game_id,
    veto_room_code: r.veto_room_code,
    map_name: r.map_name,
    team_a_score: Number(r.team_a_score),
    team_b_score: Number(r.team_b_score),
    source: r.source,
    status: r.status,
    ratings_applied: Boolean(r.ratings_applied),
    raw_log_url: r.raw_log_url,
    unmatched_players: JSON.parse(r.unmatched_players_json || "[]"),
    rating_deltas: JSON.parse(r.rating_deltas_json || "[]"),
    played_at: r.played_at,
    participants,
  };
}

/**
 * Transactionally confirms a match and applies OpenSkill rating updates once,
 * guarded by `WHERE id = ? AND ratings_applied = 0`.
 */
export function confirmMatchAndApplyRatings(matchId: string): {
  alreadyFinalized: boolean;
  match: Match;
} {
  return runInTransaction((db) => {
    const row = db
      .prepare(
        `SELECT id, game_id, team_a_score, team_b_score, ratings_applied, status
         FROM matches WHERE id = ?`
      )
      .get(matchId) as
      | {
          id: string;
          game_id: string;
          team_a_score: number;
          team_b_score: number;
          ratings_applied: number;
          status: string;
        }
      | undefined;

    if (!row) {
      throw new Error("Match not found.");
    }

    if (row.ratings_applied) {
      const existing = getMatchById(matchId)!;
      return { alreadyFinalized: true, match: existing };
    }

    const participants = db
      .prepare(
        `SELECT mp.player_id, mp.team, mp.play_weight, p.nickname,
                COALESCE(pr.mu, 25.0) AS mu,
                COALESCE(pr.sigma, 8.333) AS sigma,
                COALESCE(pr.matches_played, 0) AS matches_played
         FROM match_participants mp
         JOIN players p ON p.id = mp.player_id
         LEFT JOIN player_ratings pr ON pr.player_id = mp.player_id AND pr.game_id = ?
         WHERE mp.match_id = ?`
      )
      .all(row.game_id, matchId) as Array<{
      player_id: string;
      team: "A" | "B";
      play_weight: number;
      nickname: string;
      mu: number;
      sigma: number;
      matches_played: number;
    }>;

    const teamA = participants.filter((p) => p.team === "A");
    const teamB = participants.filter((p) => p.team === "B");

    if (teamA.length === 0 || teamB.length === 0) {
      throw new Error("Both Team A and Team B must have at least one player to confirm.");
    }

    const updated = computeUpdatedRatings(
      teamA.map((p) => ({
        playerId: p.player_id,
        mu: Number(p.mu),
        sigma: Number(p.sigma),
        playWeight: Number(p.play_weight),
      })),
      teamB.map((p) => ({
        playerId: p.player_id,
        mu: Number(p.mu),
        sigma: Number(p.sigma),
        playWeight: Number(p.play_weight),
      })),
      Number(row.team_a_score),
      Number(row.team_b_score)
    );

    // Guarded single-application update
    const guard = db
      .prepare(
        `UPDATE matches SET status = 'final', ratings_applied = 1 WHERE id = ? AND ratings_applied = 0`
      )
      .run(matchId);

    if (guard.changes === 0) {
      return { alreadyFinalized: true, match: getMatchById(matchId)! };
    }

    const deltas: RatingDelta[] = [];
    const upsertRating = db.prepare(
      `INSERT INTO player_ratings (player_id, game_id, mu, sigma, matches_played)
       VALUES (?, ?, ?, ?, 1)
       ON CONFLICT(player_id, game_id) DO UPDATE SET
         mu = excluded.mu,
         sigma = excluded.sigma,
         matches_played = player_ratings.matches_played + 1`
    );

    const allUpdated = [
      ...updated.teamA.map((u) => ({ ...u, team: "A" as const })),
      ...updated.teamB.map((u) => ({ ...u, team: "B" as const })),
    ];

    for (const u of allUpdated) {
      const before = participants.find((p) => p.player_id === u.playerId)!;
      upsertRating.run(u.playerId, row.game_id, u.mu, u.sigma);
      deltas.push({
        player_id: u.playerId,
        nickname: before.nickname,
        team: u.team,
        mu_before: Number(before.mu),
        mu_after: u.mu,
        sigma_before: Number(before.sigma),
        sigma_after: u.sigma,
      });
    }

    db.prepare(`UPDATE matches SET rating_deltas_json = ? WHERE id = ?`).run(
      JSON.stringify(deltas),
      matchId
    );

    return { alreadyFinalized: false, match: getMatchById(matchId)! };
  });
}

export function listIngestTokens(): IngestToken[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT t.id, t.label, t.owner_player_id, p.nickname AS owner_nickname, t.revoked_at, t.created_at
       FROM cs2_ingest_tokens t
       LEFT JOIN players p ON p.id = t.owner_player_id
       ORDER BY t.created_at DESC`
    )
    .all() as unknown as IngestToken[];
  return rows;
}

/**
 * Ingests parsed CS2 lines into a live or pending_confirm match.
 */
export function ingestParsedLinesIntoMatch(params: {
  lines: string[];
  source: MatchSource;
  forceNewMatch?: boolean;
}): { matchId: string; eventsParsed: number; status: "live" | "pending_confirm" } {
  const game = getDefaultGame();

  return runInTransaction((db) => {
    // Find current active 'live' match unless forceNewMatch or Match_Start starts a fresh one
    const parsed = parseCs2LogLines(params.lines);

    let liveMatch = params.forceNewMatch
      ? undefined
      : (db
          .prepare(
            `SELECT id, map_name, team_a_score, team_b_score, unmatched_players_json
             FROM matches
             WHERE game_id = ? AND status = 'live'
             ORDER BY played_at DESC LIMIT 1`
          )
          .get(game.id) as
          | {
              id: string;
              map_name: string | null;
              team_a_score: number;
              team_b_score: number;
              unmatched_players_json: string;
            }
          | undefined);

    if (!liveMatch || (parsed.matchStarted && !params.forceNewMatch && liveMatch)) {
      if (parsed.matchStarted && liveMatch) {
        // Reset current live match or create a new one if it already had scores
        if (liveMatch.team_a_score > 0 || liveMatch.team_b_score > 0) {
          liveMatch = undefined;
        }
      }
    }

    let matchId: string;
    let existingUnmatched: UnmatchedPlayerEntry[] = [];

    if (!liveMatch) {
      matchId = `m_${crypto.randomUUID().slice(0, 12)}`;
      const initialStatus = parsed.gameOver ? "pending_confirm" : "live";
      db.prepare(
        `INSERT INTO matches (id, game_id, map_name, team_a_score, team_b_score, source, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        matchId,
        game.id,
        parsed.mapName,
        parsed.teamAScore,
        parsed.teamBScore,
        params.source,
        initialStatus
      );
    } else {
      matchId = liveMatch.id;
      existingUnmatched = JSON.parse(liveMatch.unmatched_players_json || "[]");
      const nextMap = parsed.mapName || liveMatch.map_name;
      const nextA = parsed.teamAScore > 0 || parsed.gameOver ? parsed.teamAScore : liveMatch.team_a_score;
      const nextB = parsed.teamBScore > 0 || parsed.gameOver ? parsed.teamBScore : liveMatch.team_b_score;
      const nextStatus = parsed.gameOver ? "pending_confirm" : "live";

      db.prepare(
        `UPDATE matches SET map_name = ?, team_a_score = ?, team_b_score = ?, status = ? WHERE id = ?`
      ).run(nextMap, nextA, nextB, nextStatus, matchId);
    }

    // Map players by SteamID64
    const lookupPlayer = db.prepare(`SELECT id FROM players WHERE steam_id64 = ?`);
    const upsertParticipant = db.prepare(
      `INSERT INTO match_participants (match_id, player_id, team, kills, deaths, assists, damage, play_weight)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1.0)
       ON CONFLICT(match_id, player_id) DO UPDATE SET
         team = excluded.team,
         kills = match_participants.kills + excluded.kills,
         deaths = match_participants.deaths + excluded.deaths,
         assists = match_participants.assists + excluded.assists,
         damage = match_participants.damage + excluded.damage`
    );

    const unmatchedMap = new Map<string, UnmatchedPlayerEntry>();
    for (const u of existingUnmatched) {
      unmatchedMap.set(u.steam_id64, u);
    }

    for (const stats of Object.values(parsed.players)) {
      const playerRow = lookupPlayer.get(stats.steamId64) as { id: string } | undefined;
      if (playerRow) {
        upsertParticipant.run(
          matchId,
          playerRow.id,
          stats.team,
          stats.kills,
          stats.deaths,
          stats.assists,
          stats.damage
        );
      } else {
        const prev = unmatchedMap.get(stats.steamId64);
        unmatchedMap.set(stats.steamId64, {
          steam_id64: stats.steamId64,
          last_name: stats.lastName,
          team: stats.team,
          kills: (prev?.kills ?? 0) + stats.kills,
          deaths: (prev?.deaths ?? 0) + stats.deaths,
          assists: (prev?.assists ?? 0) + stats.assists,
          damage: (prev?.damage ?? 0) + stats.damage,
        });
      }
    }

    db.prepare(`UPDATE matches SET unmatched_players_json = ? WHERE id = ?`).run(
      JSON.stringify(Array.from(unmatchedMap.values())),
      matchId
    );

    const finalStatus = parsed.gameOver ? "pending_confirm" : "live";
    return {
      matchId,
      eventsParsed: parsed.eventsParsed,
      status: finalStatus,
    };
  });
}
