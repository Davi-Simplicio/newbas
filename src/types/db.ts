export interface MapEntry {
  slug: string; // e.g. 'de_mirage'
  name: string; // e.g. 'Mirage'
}

export interface MapPools {
  active_duty: MapEntry[];
  reserve: MapEntry[];
}

export interface Game {
  id: string;
  slug: string;
  name: string;
  team_size: number;
  map_pools: MapPools;
}

export interface Player {
  id: string;
  nickname: string;
  steam_id64: string | null;
  discord_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface PlayerRating {
  player_id: string;
  game_id: string;
  mu: number;
  sigma: number;
  points: number;
  matches_played: number;
}

export interface PlayerWithStats extends Player {
  mu: number;
  sigma: number;
  points: number;
  ordinal: number; // mu - 3 * sigma (conservative skill display) or display score
  matches_played: number;
  wins: number;
  losses: number;
  draws: number;
  total_kills: number;
  total_deaths: number;
  total_assists: number;
  total_damage: number;
}

export type VetoMode = "classic" | "premier";

export interface VetoAction {
  step: number;
  team: "A" | "B" | "SERVER";
  type: "ban" | "pick" | "draw";
  mapSlug: string;
  actorName?: string;
  timestamp: string;
}

export interface VetoState {
  phase: "waiting" | "in_progress" | "completed";
  turnTeam: "A" | "B" | null;
  turnAction: "ban" | "pick" | null;
  remainingPicksThisTurn: number;
  bannedMaps: string[];
  pickedMaps: string[];
  actions: VetoAction[];
  teamAIds: string[];
  teamBIds: string[];
  poolName: "active_duty" | "reserve" | "all" | "custom";
}

export interface VetoRoom {
  code: string;
  game_id: string;
  mode: VetoMode;
  map_pool: MapEntry[];
  state: VetoState;
  captain_a_id: string | null;
  captain_b_id: string | null;
  decider_map: string | null;
  created_at: string;
}

export type MatchSource = "manual" | "log_upload" | "watcher" | "http_stream" | "demo";
export type MatchStatus = "live" | "pending_confirm" | "final";

export interface UnmatchedPlayerEntry {
  steam_id64: string;
  last_name: string;
  team: "A" | "B";
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  headshots?: number;
  flash_assists?: number;
}

export interface RatingDelta {
  player_id: string;
  nickname: string;
  team: "A" | "B";
  mu_before: number;
  mu_after: number;
  sigma_before: number;
  sigma_after: number;
  points_before?: number;
  points_after?: number;
  points_delta?: number;
}

export interface MatchParticipant {
  match_id: string;
  player_id: string;
  nickname?: string;
  steam_id64?: string | null;
  team: "A" | "B";
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  headshots: number;
  flash_assists: number;
  play_weight: number;
}

export interface PlayerMapStat {
  map_name: string;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  win_rate: number;
  rounds: number;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  headshots: number;
  kd: number;
  adr: number;
  hs_pct: number;
}

export interface PlayerSynergyStat {
  player_id: string;
  nickname: string;
  matches: number;
  wins: number;
  losses: number;
  win_rate: number;
}

export interface PlayerMatchEntry {
  match_id: string;
  map_name: string;
  played_at: string;
  team: "A" | "B";
  team_score: number;
  opponent_score: number;
  result: "W" | "L" | "D";
  rounds: number;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  headshots: number;
  flash_assists: number;
  kd: number;
  adr: number;
  hs_pct: number;
  mu_before: number | null;
  mu_after: number | null;
  mu_delta: number | null;
  points_before: number | null;
  points_after: number | null;
  points_delta: number | null;
}

export interface PlayerProfileStats {
  player: PlayerWithStats;
  summary: {
    matches: number;
    wins: number;
    losses: number;
    draws: number;
    win_rate: number;
    total_rounds: number;
    kills: number;
    deaths: number;
    assists: number;
    damage: number;
    headshots: number;
    flash_assists: number;
    kd: number;
    kd_diff: number;
    adr: number;
    hs_pct: number;
    kpr: number;
    dpr: number;
    apr: number;
    rating_est: number; // HLTV 2.0-style approximate rating
    current_streak: { type: "W" | "L" | "D" | null; count: number };
    recent_form: Array<"W" | "L" | "D">;
  };
  rating_history: Array<{
    match_id: string;
    played_at: string;
    map_name: string;
    mu: number;
    delta: number;
    points: number;
    points_delta: number;
  }>;
  maps: PlayerMapStat[];
  best_teammates: PlayerSynergyStat[];
  vs_opponents: PlayerSynergyStat[];
  recent_matches: PlayerMatchEntry[];
}

export interface Match {
  id: string;
  game_id: string;
  veto_room_code: string | null;
  map_name: string | null;
  team_a_score: number;
  team_b_score: number;
  source: MatchSource;
  status: MatchStatus;
  ratings_applied: boolean;
  raw_log_url: string | null;
  unmatched_players: UnmatchedPlayerEntry[];
  rating_deltas: RatingDelta[];
  played_at: string;
  participants?: MatchParticipant[];
}

export interface IngestToken {
  id: string;
  label: string;
  owner_player_id: string | null;
  owner_nickname?: string | null;
  revoked_at: string | null;
  created_at: string;
}
