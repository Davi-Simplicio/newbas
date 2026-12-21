"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PlayerProfileStats, PlayerWithStats } from "@/types/db";
import { getRankProgress } from "@/lib/ranks";
import { RankBadge, RankEmblem } from "@/components/RankBadge";

interface PlayerStatsViewProps {
  players: PlayerWithStats[];
  initialProfile: PlayerProfileStats | null;
}

function formatMapLabel(slug: string): string {
  return slug
    .replace(/^(de_|cs_)/i, "")
    .replace(/^\w/, (c) => c.toUpperCase());
}

function RatingChart({
  history,
}: {
  history: PlayerProfileStats["rating_history"];
}) {
  if (history.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-sm border border-base-300 bg-base-200/40 text-xs text-base-content/50">
        No rated matches yet.
      </div>
    );
  }

  const width = 640;
  const height = 176;
  const padX = 36;
  const padY = 20;

  const values = history.map((h) => h.points);
  const minVal = Math.min(...values) - 20;
  const maxVal = Math.max(...values) + 20;
  const span = Math.max(40, maxVal - minVal);

  const points = history.map((h, i) => {
    const x =
      history.length === 1
        ? width / 2
        : padX + (i / (history.length - 1)) * (width - padX * 2);
    const y = height - padY - ((h.points - minVal) / span) * (height - padY * 2);
    return { x, y, ...h };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-44 w-full min-w-[360px]"
        role="img"
        aria-label="OpenSkill rating history"
      >
        {[0, 0.5, 1].map((t, idx) => {
          const y = padY + t * (height - padY * 2);
          const labelVal = Math.round(maxVal - t * span);
          return (
            <g key={idx}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#262b33"
                strokeWidth="1"
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                fill="#8a929e"
                className="text-[9px] font-mono"
              >
                {labelVal}
              </text>
            </g>
          );
        })}

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#5a82a6"
            strokeWidth="2"
            strokeLinejoin="miter"
            points={polylinePoints}
          />
        )}

        {points.map((p) => (
          <circle
            key={p.match_id}
            cx={p.x}
            cy={p.y}
            r={3.5}
            fill={p.points_delta >= 0 ? "#3e8e63" : "#b84a4a"}
            stroke="#171a1f"
            strokeWidth="1.5"
          >
            <title>
              {`${formatMapLabel(p.map_name)} — ${p.points} PTS (${
                p.points_delta >= 0 ? "+" : ""
              }${p.points_delta})`}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

export function PlayerStatsView({
  players,
  initialProfile,
}: PlayerStatsViewProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<PlayerProfileStats | null>(
    initialProfile
  );
  const [selectedMap, setSelectedMap] = useState<string>("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setProfile(initialProfile);
    setSelectedMap("");
  }, [initialProfile]);

  async function handleMapChange(mapSlug: string) {
    if (!profile) return;
    setSelectedMap(mapSlug);
    setLoading(true);
    try {
      const qs = mapSlug ? `?map=${encodeURIComponent(mapSlug)}` : "";
      const res = await fetch(`/api/players/${profile.player.id}/stats${qs}`);
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
      }
    } finally {
      setLoading(false);
    }
  }

  if (players.length === 0 || !profile) {
    return (
      <div className="rounded border border-base-300 bg-base-100 p-8 text-center">
        <h1 className="text-base font-semibold">No players registered</h1>
        <p className="mt-1 text-xs text-base-content/60">
          Add players in the Roster tab to view individual stats.
        </p>
        <Link href="/players" className="btn btn-primary btn-sm mt-4">
          Open Roster
        </Link>
      </div>
    );
  }

  const { player, summary } = profile;
  const rankProgress = getRankProgress(player.points);

  const ratingColor =
    summary.rating_est >= 1.15
      ? "text-success"
      : summary.rating_est >= 0.95
        ? "text-warning"
        : summary.matches > 0
          ? "text-error"
          : "text-base-content/40";

  return (
    <div className="space-y-5">
      {/* Switcher & Map Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-base-300 bg-base-100 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={player.id}
            onChange={(e) => router.push(`/players/${e.target.value}`)}
            className="select select-xs select-bordered font-medium"
          >
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nickname} ({p.points} PTS)
              </option>
            ))}
          </select>

          <div className="hidden flex-wrap gap-1 lg:flex">
            {players.slice(0, 8).map((p) => (
              <Link
                key={p.id}
                href={`/players/${p.id}`}
                className={`rounded-sm px-2 py-1 text-xs font-medium transition-colors ${
                  p.id === player.id
                    ? "bg-base-300 text-base-content"
                    : "text-base-content/60 hover:bg-base-200 hover:text-base-content"
                }`}
              >
                {p.nickname}
              </Link>
            ))}
          </div>
        </div>

        <select
          value={selectedMap}
          onChange={(e) => handleMapChange(e.target.value)}
          className="select select-xs select-bordered"
        >
          <option value="">
            All maps ({profile.maps.reduce((s, m) => s + m.matches, 0)})
          </option>
          {profile.maps.map((m) => (
            <option key={m.map_name} value={m.map_name}>
              {formatMapLabel(m.map_name)} ({m.matches})
            </option>
          ))}
        </select>
      </div>

      {/* Player Identity & Rank Header */}
      <div className="flex flex-col gap-5 rounded border border-base-300 bg-base-100 p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <RankEmblem rankId={rankProgress.current.id} size={52} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight">
                {player.nickname}
              </h1>
              <RankBadge rank={rankProgress.current} size="sm" showTier />
              {summary.current_streak.type &&
                summary.current_streak.count >= 2 && (
                  <span
                    className={`rounded-sm px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                      summary.current_streak.type === "W"
                        ? "bg-success/15 text-success"
                        : "bg-error/15 text-error"
                    }`}
                  >
                    {summary.current_streak.count}
                    {summary.current_streak.type} streak
                  </span>
                )}
            </div>

            <p className="mt-1 font-mono text-xs text-base-content/55">
              {player.points.toLocaleString()} PTS
              {" · "}
              {player.steam_id64
                ? `SteamID64 ${player.steam_id64}`
                : "SteamID64 not linked"}
            </p>

            <div className="mt-2.5 flex items-center gap-3">
              <div className="h-1.5 w-40 overflow-hidden rounded-sm bg-base-300">
                <div
                  className="h-full"
                  style={{
                    width: `${rankProgress.progressPct}%`,
                    backgroundColor: rankProgress.current.accentHex,
                  }}
                />
              </div>
              <span className="font-mono text-[11px] text-base-content/60">
                {rankProgress.requirementText}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1 md:items-end">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-base-content/50">
            Last 10
          </span>
          <div className="flex items-center gap-1">
            {summary.recent_form.length > 0 ? (
              summary.recent_form.map((res, idx) => (
                <span
                  key={idx}
                  className={`flex h-6 w-6 items-center justify-center rounded-sm font-mono text-xs font-bold ${
                    res === "W"
                      ? "bg-success/20 text-success"
                      : res === "L"
                        ? "bg-error/20 text-error"
                        : "bg-base-300 text-base-content/70"
                  }`}
                >
                  {res}
                </span>
              ))
            ) : (
              <span className="text-xs text-base-content/45">—</span>
            )}
          </div>
        </div>
      </div>

      {/* Core Metrics Strip */}
      <div
        className={`stats stats-vertical w-full rounded border border-base-300 bg-base-100 lg:stats-horizontal transition-opacity ${
          loading ? "opacity-60" : "opacity-100"
        }`}
      >
        <div className="stat px-4 py-3">
          <div className="stat-title text-xs">Rating</div>
          <div className={`stat-value font-mono text-2xl ${ratingColor}`}>
            {summary.matches > 0 ? summary.rating_est.toFixed(2) : "—"}
          </div>
          <div className="stat-desc text-[11px]">HLTV est.</div>
        </div>

        <div className="stat px-4 py-3">
          <div className="stat-title text-xs">K/D</div>
          <div
            className={`stat-value font-mono text-2xl ${
              summary.kd >= 1.0
                ? "text-success"
                : summary.matches > 0
                  ? "text-error"
                  : "text-base-content/40"
            }`}
          >
            {summary.matches > 0 ? summary.kd.toFixed(2) : "—"}
          </div>
          <div className="stat-desc font-mono text-[11px]">
            {summary.kills}/{summary.deaths} ({summary.kd_diff >= 0 ? "+" : ""}
            {summary.kd_diff})
          </div>
        </div>

        <div className="stat px-4 py-3">
          <div className="stat-title text-xs">ADR</div>
          <div className="stat-value font-mono text-2xl">
            {summary.matches > 0 ? summary.adr.toFixed(1) : "—"}
          </div>
          <div className="stat-desc font-mono text-[11px]">
            {summary.total_rounds} rounds
          </div>
        </div>

        <div className="stat px-4 py-3">
          <div className="stat-title text-xs">HS %</div>
          <div className="stat-value font-mono text-2xl">
            {summary.kills > 0 ? `${summary.hs_pct}%` : "—"}
          </div>
          <div className="stat-desc font-mono text-[11px]">
            {summary.headshots} HS
          </div>
        </div>

        <div className="stat px-4 py-3">
          <div className="stat-title text-xs">Win Rate</div>
          <div
            className={`stat-value font-mono text-2xl ${
              summary.win_rate >= 50
                ? "text-success"
                : summary.matches > 0
                  ? "text-error"
                  : "text-base-content/40"
            }`}
          >
            {summary.matches > 0 ? `${summary.win_rate}%` : "—"}
          </div>
          <div className="stat-desc font-mono text-[11px]">
            {summary.wins}W–{summary.losses}L
            {summary.draws > 0 ? `–${summary.draws}D` : ""}
          </div>
        </div>

        <div className="stat px-4 py-3">
          <div className="stat-title text-xs">KPR / DPR</div>
          <div className="stat-value font-mono text-2xl">
            {summary.matches > 0
              ? `${summary.kpr.toFixed(2)} / ${summary.dpr.toFixed(2)}`
              : "—"}
          </div>
          <div className="stat-desc font-mono text-[11px]">
            {summary.assists}A · {summary.flash_assists} FA
          </div>
        </div>
      </div>

      {/* Rating History + Map Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded border border-base-300 bg-base-100 p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
              Points History
            </h2>
            <span className="font-mono text-xs text-base-content/50">
              {profile.rating_history.length} matches
            </span>
          </div>
          <RatingChart history={profile.rating_history} />
        </div>

        <div className="rounded border border-base-300 bg-base-100 p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
              Maps
            </h2>
            {selectedMap && (
              <button
                type="button"
                onClick={() => handleMapChange("")}
                className="text-xs text-primary hover:underline"
              >
                Show all
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="table table-xs">
              <thead>
                <tr className="border-b border-base-300 text-[10px] uppercase text-base-content/50">
                  <th>Map</th>
                  <th className="text-right">W–L</th>
                  <th className="text-right">Win%</th>
                  <th className="text-right">K/D</th>
                  <th className="text-right">ADR</th>
                  <th className="text-right">HS%</th>
                </tr>
              </thead>
              <tbody>
                {profile.maps.map((m) => {
                  const active =
                    selectedMap.toLowerCase() === m.map_name.toLowerCase();
                  return (
                    <tr
                      key={m.map_name}
                      onClick={() => handleMapChange(active ? "" : m.map_name)}
                      className={`cursor-pointer border-b border-base-300/60 last:border-b-0 ${
                        active ? "bg-base-300" : "hover:bg-base-200/70"
                      }`}
                    >
                      <td className="font-medium">
                        {formatMapLabel(m.map_name)}
                      </td>
                      <td className="text-right font-mono">
                        {m.wins}–{m.losses}
                      </td>
                      <td
                        className={`text-right font-mono ${
                          m.win_rate >= 50 ? "text-success" : "text-error"
                        }`}
                      >
                        {m.win_rate}%
                      </td>
                      <td className="text-right font-mono">{m.kd.toFixed(2)}</td>
                      <td className="text-right font-mono">
                        {m.adr.toFixed(1)}
                      </td>
                      <td className="text-right font-mono">{m.hs_pct}%</td>
                    </tr>
                  );
                })}
                {profile.maps.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-6 text-center text-base-content/45"
                    >
                      No map data yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Teammates & Opponents */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {[
          {
            title: "Teammates",
            list: profile.best_teammates,
            empty: "No teammate records yet.",
          },
          {
            title: "Opponents",
            list: profile.vs_opponents,
            empty: "No opponent records yet.",
          },
        ].map((block) => (
          <div
            key={block.title}
            className="rounded border border-base-300 bg-base-100 p-4"
          >
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-base-content/70">
              {block.title}
            </h2>
            {block.list.length === 0 ? (
              <p className="py-4 text-center text-xs text-base-content/45">
                {block.empty}
              </p>
            ) : (
              <div className="divide-y divide-base-300/60">
                {block.list.map((s) => (
                  <Link
                    key={s.player_id}
                    href={`/players/${s.player_id}`}
                    className="flex items-center justify-between py-2 text-xs hover:text-primary"
                  >
                    <span className="font-medium">{s.nickname}</span>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="text-base-content/60">
                        {s.wins}W–{s.losses}L ({s.matches})
                      </span>
                      <span
                        className={`w-10 text-right font-semibold ${
                          s.win_rate >= 50 ? "text-success" : "text-error"
                        }`}
                      >
                        {s.win_rate}%
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Match History */}
      <div className="overflow-hidden rounded border border-base-300 bg-base-100">
        <div className="border-b border-base-300 px-4 py-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
            Recent Matches
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="table table-xs">
            <thead>
              <tr className="border-b border-base-300 text-[10px] uppercase text-base-content/50">
                <th>Date</th>
                <th>Map</th>
                <th className="text-center">Result</th>
                <th className="text-right">K / D / A</th>
                <th className="text-right">K/D</th>
                <th className="text-right">ADR</th>
                <th className="text-right">HS%</th>
                <th className="text-right">PTS</th>
              </tr>
            </thead>
            <tbody>
              {profile.recent_matches.map((m) => (
                <tr
                  key={m.match_id}
                  className="border-b border-base-300/60 last:border-b-0 hover:bg-base-200/70"
                >
                  <td className="font-mono text-base-content/60">
                    {new Date(m.played_at).toLocaleDateString()}
                  </td>
                  <td className="font-medium">{formatMapLabel(m.map_name)}</td>
                  <td className="text-center">
                    <span
                      className={`inline-block rounded-sm px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        m.result === "W"
                          ? "bg-success/15 text-success"
                          : m.result === "L"
                            ? "bg-error/15 text-error"
                            : "bg-base-300 text-base-content/70"
                      }`}
                    >
                      {m.result} {m.team_score}:{m.opponent_score}
                    </span>
                  </td>
                  <td className="text-right font-mono">
                    {m.kills} / {m.deaths} / {m.assists}
                  </td>
                  <td
                    className={`text-right font-mono font-semibold ${
                      m.kd >= 1.0 ? "text-success" : "text-error"
                    }`}
                  >
                    {m.kd.toFixed(2)}
                  </td>
                  <td className="text-right font-mono">{m.adr.toFixed(1)}</td>
                  <td className="text-right font-mono">{m.hs_pct}%</td>
                  <td className="text-right font-mono">
                    {m.points_delta !== null ? (
                      <span
                        className={
                          m.points_delta >= 0 ? "text-success" : "text-error"
                        }
                      >
                        {m.points_delta >= 0 ? "+" : ""}
                        {m.points_delta}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
              {profile.recent_matches.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-base-content/45"
                  >
                    No finalized matches for this player.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
