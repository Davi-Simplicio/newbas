"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Crosshair,
  CheckCircle2,
  Clock,
  Radio,
  Trash2,
  Link2,
  PlusCircle,
  TrendingUp,
} from "lucide-react";
import type { Match, PlayerWithStats } from "@/types/db";

export default function MatchesPage() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [linkSelections, setLinkSelections] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      const [mRes, pRes] = await Promise.all([
        fetch("/api/matches").then((r) => r.json()),
        fetch("/api/players").then((r) => r.json()),
      ]);
      setMatches(mRes.matches || []);
      setPlayers(pRes.players || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleConfirm(matchId: string) {
    setBusyId(matchId);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}/confirm`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to confirm match");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirmation failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleLinkSteam(matchId: string, steamId64: string) {
    const key = `${matchId}:${steamId64}`;
    const playerId = linkSelections[key];
    if (!playerId) return;
    setBusyId(matchId);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkSteamId64: steamId64, playerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to link player");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Link failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(matchId: string) {
    if (!confirm("Delete this match record?")) return;
    await fetch(`/api/matches/${matchId}`, { method: "DELETE" });
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Crosshair className="h-6 w-6 text-amber-400" />
          <div>
            <h1 className="text-xl font-bold text-white">Match History</h1>
            <p className="text-xs text-slate-400">
              Review automated watcher logs, link unmatched SteamID64s, and confirm OpenSkill rating updates.
            </p>
          </div>
        </div>
        <Link
          href="/matches/new"
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
        >
          <PlusCircle className="h-4 w-4" />
          Log Manual / Upload .log
        </Link>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading matches...</p>
      ) : matches.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#121722] p-8 text-center">
          <p className="text-sm text-slate-400">No matches recorded yet.</p>
          <Link
            href="/matches/new"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Log Your First Match
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {matches.map((m) => {
            const teamA = (m.participants || []).filter((p) => p.team === "A");
            const teamB = (m.participants || []).filter((p) => p.team === "B");
            const deltasByPlayer = new Map(
              (m.rating_deltas || []).map((d) => [d.player_id, d])
            );

            return (
              <div
                key={m.id}
                className="rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-4"
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {m.status === "final" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Final
                      </span>
                    ) : m.status === "pending_confirm" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        <Clock className="h-3.5 w-3.5" /> Pending Confirm
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                        <Radio className="h-3.5 w-3.5 animate-pulse" /> Live
                      </span>
                    )}

                    <span className="font-mono text-sm font-bold text-white">
                      {m.map_name || "Unknown Map"}
                    </span>

                    <div className="flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-1 font-mono text-sm font-bold">
                      <span className="text-cyan-400">{m.team_a_score}</span>
                      <span className="text-slate-600">:</span>
                      <span className="text-orange-400">{m.team_b_score}</span>
                    </div>

                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] uppercase tracking-wider text-slate-400">
                      {m.source}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">
                      {new Date(m.played_at).toLocaleString()}
                    </span>
                    {!m.ratings_applied && (
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => handleConfirm(m.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <TrendingUp className="h-3.5 w-3.5" />
                        {busyId === m.id ? "Applying..." : "Confirm & Apply Ratings"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      className="rounded-lg bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                      title="Delete match"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Unmatched SteamID64 warning */}
                {m.unmatched_players.length > 0 && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <Link2 className="h-4 w-4" />
                      Unrecognized SteamID64 Players — Link once to map future logs automatically:
                    </p>
                    {m.unmatched_players.map((u) => {
                      const key = `${m.id}:${u.steam_id64}`;
                      return (
                        <div
                          key={u.steam_id64}
                          className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-950/60 px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-white">
                              {u.last_name}
                            </span>{" "}
                            <span className="font-mono text-slate-400">
                              ({u.steam_id64})
                            </span>{" "}
                            <span className="text-slate-400">
                              · Team {u.team} · {u.kills}/{u.deaths}/{u.assists}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={linkSelections[key] || ""}
                              onChange={(e) =>
                                setLinkSelections((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            >
                              <option value="">Select roster player...</option>
                              {players.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.nickname}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={!linkSelections[key] || busyId === m.id}
                              onClick={() => handleLinkSteam(m.id, u.steam_id64)}
                              className="rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                            >
                              Link
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Team Tables */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {[
                    { label: "Team A (CT)", list: teamA, color: "text-cyan-400" },
                    { label: "Team B (T)", list: teamB, color: "text-orange-400" },
                  ].map((group) => (
                    <div
                      key={group.label}
                      className="overflow-hidden rounded-lg border border-slate-800/80 bg-slate-950/40"
                    >
                      <div className="border-b border-slate-800/80 px-3 py-2">
                        <span className={`text-xs font-semibold uppercase ${group.color}`}>
                          {group.label}
                        </span>
                      </div>
                      <table className="w-full text-left text-xs">
                        <thead className="text-[10px] uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-1.5">Player</th>
                            <th className="px-2 py-1.5 text-right">K</th>
                            <th className="px-2 py-1.5 text-right">D</th>
                            <th className="px-2 py-1.5 text-right">A</th>
                            <th className="px-2 py-1.5 text-right">DMG</th>
                            <th className="px-3 py-1.5 text-right">Δ μ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/50">
                          {group.list.map((p) => {
                            const delta = deltasByPlayer.get(p.player_id);
                            const diff = delta
                              ? delta.mu_after - delta.mu_before
                              : null;
                            return (
                              <tr key={p.player_id}>
                                <td className="px-3 py-1.5 font-medium text-slate-200">
                                  {p.nickname}
                                  {p.play_weight < 1 && (
                                    <span className="ml-1 text-[10px] text-slate-500">
                                      ({Math.round(p.play_weight * 100)}%)
                                    </span>
                                  )}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-slate-300">
                                  {p.kills}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-slate-400">
                                  {p.deaths}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-slate-400">
                                  {p.assists}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-slate-400">
                                  {p.damage}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono">
                                  {diff !== null ? (
                                    <span
                                      className={
                                        diff >= 0
                                          ? "text-emerald-400"
                                          : "text-rose-400"
                                      }
                                    >
                                      {diff >= 0 ? "+" : ""}
                                      {diff.toFixed(2)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-600">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                          {group.list.length === 0 && (
                            <tr>
                              <td
                                colSpan={6}
                                className="px-3 py-3 text-center text-slate-500"
                              >
                                No matched players
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
