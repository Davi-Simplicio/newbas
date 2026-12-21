"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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
        <div>
          <h1 className="text-xl font-bold">Match History</h1>
          <p className="text-xs opacity-70">
            Review watcher logs, link unmatched SteamID64s, and confirm OpenSkill rating updates.
          </p>
        </div>
        <Link href="/matches/new" className="btn btn-primary btn-sm">
          Log Manual / Upload .log
        </Link>
      </div>

      {error && (
        <div role="alert" className="alert alert-error alert-soft py-2 text-xs">
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm opacity-60">Loading matches...</p>
      ) : matches.length === 0 ? (
        <div className="card card-border bg-base-100">
          <div className="card-body items-center text-center py-10">
            <p className="text-sm opacity-70">No matches recorded yet.</p>
            <Link href="/matches/new" className="btn btn-primary btn-sm mt-2">
              Log Your First Match
            </Link>
          </div>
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
              <div key={m.id} className="card card-border bg-base-100">
                <div className="card-body gap-4 p-5">
                  {/* Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 pb-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {m.status === "final" ? (
                        <span className="badge badge-success badge-sm">Final</span>
                      ) : m.status === "pending_confirm" ? (
                        <span className="badge badge-warning badge-sm">
                          Pending Confirm
                        </span>
                      ) : (
                        <span className="badge badge-info badge-sm">Live</span>
                      )}

                      <span className="font-mono text-sm font-bold">
                        {m.map_name || "Unknown Map"}
                      </span>

                      <div className="badge badge-neutral font-mono font-bold gap-1.5 px-3 py-2.5">
                        <span className="text-info">{m.team_a_score}</span>
                        <span className="opacity-50">:</span>
                        <span className="text-warning">{m.team_b_score}</span>
                      </div>

                      <span className="badge badge-ghost badge-xs uppercase">
                        {m.source}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs opacity-60">
                        {new Date(m.played_at).toLocaleString()}
                      </span>
                      {!m.ratings_applied && (
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => handleConfirm(m.id)}
                          className="btn btn-success btn-xs"
                        >
                          {busyId === m.id ? "Applying..." : "Confirm & Apply Ratings"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        className="btn btn-ghost btn-xs text-error"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Unmatched SteamID64 warning */}
                  {m.unmatched_players.length > 0 && (
                    <div className="alert alert-warning alert-soft flex-col items-stretch gap-2 p-3">
                      <p className="text-xs font-bold">
                        Unrecognized SteamID64 Players — Link once to map future logs automatically:
                      </p>
                      {m.unmatched_players.map((u) => {
                        const key = `${m.id}:${u.steam_id64}`;
                        return (
                          <div
                            key={u.steam_id64}
                            className="flex flex-wrap items-center justify-between gap-2 rounded bg-base-100 px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold">{u.last_name}</span>{" "}
                              <span className="font-mono opacity-60">
                                ({u.steam_id64})
                              </span>{" "}
                              <span className="opacity-70">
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
                                className="select select-xs select-bordered"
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
                                className="btn btn-xs btn-primary"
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
                      { label: "Team A (CT)", list: teamA, color: "text-info" },
                      { label: "Team B (T)", list: teamB, color: "text-warning" },
                    ].map((group) => (
                      <div
                        key={group.label}
                        className="overflow-hidden rounded border border-base-300 bg-base-200/40"
                      >
                        <div className="border-b border-base-300 px-3 py-1.5">
                          <span className={`text-xs font-bold uppercase ${group.color}`}>
                            {group.label}
                          </span>
                        </div>
                        <table className="table table-xs">
                          <thead>
                            <tr>
                              <th>Player</th>
                              <th className="text-right">K</th>
                              <th className="text-right">D</th>
                              <th className="text-right">A</th>
                              <th className="text-right">DMG</th>
                              <th className="text-right">PTS</th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.list.map((p) => {
                              const delta = deltasByPlayer.get(p.player_id);
                              const ptsDiff =
                                typeof delta?.points_delta === "number"
                                  ? delta.points_delta
                                  : null;
                              return (
                                <tr key={p.player_id}>
                                  <td className="font-medium">
                                    <Link
                                      href={`/players/${p.player_id}`}
                                      className="hover:underline"
                                    >
                                      {p.nickname}
                                    </Link>
                                    {p.play_weight < 1 && (
                                      <span className="ml-1 text-[10px] opacity-60">
                                        ({Math.round(p.play_weight * 100)}%)
                                      </span>
                                    )}
                                  </td>
                                  <td className="text-right font-mono">{p.kills}</td>
                                  <td className="text-right font-mono opacity-75">{p.deaths}</td>
                                  <td className="text-right font-mono opacity-75">{p.assists}</td>
                                  <td className="text-right font-mono opacity-75">{p.damage}</td>
                                  <td className="text-right font-mono">
                                    {ptsDiff !== null ? (
                                      <span
                                        className={
                                          ptsDiff >= 0 ? "text-success" : "text-error"
                                        }
                                      >
                                        {ptsDiff >= 0 ? "+" : ""}
                                        {ptsDiff}
                                      </span>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                            {group.list.length === 0 && (
                              <tr>
                                <td colSpan={6} className="py-3 text-center opacity-50">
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
