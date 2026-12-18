"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Shuffle,
  Swords,
  Users,
  Trophy,
  AlertCircle,
  Sparkles,
  Check,
  ArrowRight,
} from "lucide-react";
import type { Match, PlayerWithStats } from "@/types/db";
import type { TeamSplit } from "@/lib/balancer";

interface DashboardClientProps {
  initialPlayers: PlayerWithStats[];
  pendingMatches: Match[];
}

export function DashboardClient({
  initialPlayers,
  pendingMatches,
}: DashboardClientProps) {
  const router = useRouter();
  const [players, setPlayers] = useState<PlayerWithStats[]>(initialPlayers);
  const activePlayers = players.filter((p) => p.is_active);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    activePlayers.slice(0, Math.min(10, activePlayers.length)).map((p) => p.id)
  );
  const [avoidRepeats, setAvoidRepeats] = useState(true);
  const [splits, setSplits] = useState<TeamSplit[]>([]);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [creatingVetoIdx, setCreatingVetoIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  function togglePlayer(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function selectTopN(n: number) {
    setSelectedIds(activePlayers.slice(0, n).map((p) => p.id));
  }

  async function handleSeedDemo() {
    setSeeding(true);
    setError(null);
    try {
      const res = await fetch("/api/players/seed", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to seed players");
      setPlayers(data.players);
      const active = (data.players as PlayerWithStats[]).filter((p) => p.is_active);
      setSelectedIds(active.slice(0, 10).map((p) => p.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to seed demo players");
    } finally {
      setSeeding(false);
    }
  }

  async function handleBalance() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/balance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerIds: selectedIds, avoidRepeats }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate splits");
      setSplits(data.splits);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error balancing teams");
    } finally {
      setLoading(false);
    }
  }

  async function handleStartVeto(split: TeamSplit, idx: number, mode: "classic" | "premier") {
    setCreatingVetoIdx(idx);
    setError(null);
    try {
      const res = await fetch("/api/veto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          poolName: "active_duty",
          captainAId: split.teamA[0]?.id ?? null,
          captainBId: split.teamB[0]?.id ?? null,
          teamAIds: split.teamA.map((p) => p.id),
          teamBIds: split.teamB.map((p) => p.id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create veto room");
      router.push(`/veto/${data.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creating veto room");
      setCreatingVetoIdx(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Pending Match Review Banner */}
      {pendingMatches.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-amber-400" />
            <div>
              <p className="text-sm font-semibold text-amber-200">
                {pendingMatches.length} match
                {pendingMatches.length > 1 ? "es" : ""} waiting for confirmation
              </p>
              <p className="text-xs text-amber-300/80">
                Review scores, link any unmatched SteamID64s, and apply OpenSkill ratings.
              </p>
            </div>
          </div>
          <Link
            href="/matches"
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            Review Matches <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Empty State */}
      {players.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-8 text-center">
          <Users className="mx-auto h-10 w-10 text-amber-400" />
          <h2 className="mt-3 text-lg font-semibold text-white">
            Your Roster Is Empty
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            Add your friends on the Players page—or load 10 sample players to test
            the OpenSkill team balancer and real-time map veto right away.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              onClick={handleSeedDemo}
              disabled={seeding}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {seeding ? "Loading..." : "Load 10 Demo Players"}
            </button>
            <Link
              href="/players"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
            >
              Add Players Manually
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Leaderboard */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-amber-400" />
              <h1 className="text-xl font-bold text-white">Leaderboard</h1>
            </div>
            <Link
              href="/players"
              className="text-xs font-medium text-amber-400 hover:text-amber-300"
            >
              Manage Roster →
            </Link>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#121722]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 bg-slate-900/60 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3 text-right">Skill (μ)</th>
                    <th className="px-4 py-3 text-right">W–L</th>
                    <th className="px-4 py-3 text-right">Win %</th>
                    <th className="px-4 py-3 text-right">K/D</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {players.map((p, i) => {
                    const totalDecided = p.wins + p.losses;
                    const winPct =
                      totalDecided > 0
                        ? Math.round((p.wins / totalDecided) * 100)
                        : null;
                    const kd =
                      p.total_deaths > 0
                        ? (p.total_kills / p.total_deaths).toFixed(2)
                        : p.total_kills > 0
                          ? p.total_kills.toFixed(2)
                          : "—";

                    return (
                      <tr
                        key={p.id}
                        className="transition hover:bg-slate-800/35"
                      >
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">
                          {i + 1}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-white">
                              {p.nickname}
                            </span>
                            {!p.is_active && (
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                                inactive
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          <span className="font-semibold text-amber-300">
                            {p.mu.toFixed(1)}
                          </span>
                          <span className="ml-1 text-xs text-slate-500">
                            ±{p.sigma.toFixed(1)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                          {p.wins}–{p.losses}
                          {p.draws > 0 ? `–${p.draws}` : ""}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs">
                          {winPct !== null ? (
                            <span
                              className={
                                winPct >= 50
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }
                            >
                              {winPct}%
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                          {kd}
                        </td>
                      </tr>
                    );
                  })}
                  {players.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        No players yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Right: Attendance & OpenSkill Team Balancer */}
        <section className="space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shuffle className="h-5 w-5 text-cyan-400" />
              <h2 className="text-xl font-bold text-white">
                Tonight&apos;s Lobby
              </h2>
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-1 font-mono text-xs text-slate-300">
              {selectedIds.length} selected
            </span>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#121722] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => selectTopN(10)}
                  className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
                >
                  5v5 (10)
                </button>
                <button
                  type="button"
                  onClick={() => selectTopN(9)}
                  className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
                >
                  5v4 (9)
                </button>
                <button
                  type="button"
                  onClick={() => selectTopN(8)}
                  className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
                >
                  4v4 (8)
                </button>
                <button
                  type="button"
                  onClick={() => selectTopN(7)}
                  className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
                >
                  4v3 (7)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-400 hover:bg-slate-700"
                >
                  Clear
                </button>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={avoidRepeats}
                  onChange={(e) => setAvoidRepeats(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-900 accent-amber-500"
                />
                Mix recent teammates
              </label>
            </div>

            <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1">
              {activePlayers.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlayer(p.id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition ${
                      checked
                        ? "border-amber-500/60 bg-amber-500/10 text-white"
                        : "border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    <span className="truncate font-medium">{p.nickname}</span>
                    <span className="ml-2 flex items-center gap-1 font-mono text-[11px] text-slate-400">
                      {p.mu.toFixed(0)}
                      {checked && <Check className="h-3.5 w-3.5 text-amber-400" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleBalance}
              disabled={loading || selectedIds.length < 2 || selectedIds.length > 14}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Swords className="h-4 w-4" />
              {loading
                ? "Evaluating splits..."
                : selectedIds.length < 2
                  ? "Select at least 2 players"
                  : `Balance ${Math.ceil(selectedIds.length / 2)}v${Math.floor(selectedIds.length / 2)} (Top 3 Splits)`}
            </button>
          </div>
        </section>
      </div>

      {/* Top 3 Balanced Splits */}
      {splits.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-white">
            Top 3 Balanced Splits (OpenSkill)
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {splits.map((split, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#121722] p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                      Option #{idx + 1}
                    </span>
                    <span className="font-mono text-xs text-slate-400">
                      {(split.winProbA * 100).toFixed(1)}% vs{" "}
                      {(split.winProbB * 100).toFixed(1)}%
                    </span>
                  </div>

                  {/* Win Probability Bar */}
                  <div className="flex h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="bg-cyan-400"
                      style={{ width: `${split.winProbA * 100}%` }}
                    />
                    <div
                      className="bg-orange-400"
                      style={{ width: `${split.winProbB * 100}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                        Team A · CT ({split.avgMuA.toFixed(1)})
                      </p>
                      <ul className="space-y-1 text-xs text-slate-200">
                        {split.teamA.map((p, pIdx) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between rounded bg-slate-900/70 px-2 py-1"
                          >
                            <span className="truncate">
                              {p.nickname}
                              {pIdx === 0 && (
                                <span className="ml-1 text-[10px] text-cyan-400">
                                  ★
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {p.mu.toFixed(0)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-orange-400">
                        Team B · T ({split.avgMuB.toFixed(1)})
                      </p>
                      <ul className="space-y-1 text-xs text-slate-200">
                        {split.teamB.map((p, pIdx) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between rounded bg-slate-900/70 px-2 py-1"
                          >
                            <span className="truncate">
                              {p.nickname}
                              {pIdx === 0 && (
                                <span className="ml-1 text-[10px] text-orange-400">
                                  ★
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {p.mu.toFixed(0)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex gap-2 border-t border-slate-800 pt-3">
                  <button
                    type="button"
                    disabled={creatingVetoIdx !== null}
                    onClick={() => handleStartVeto(split, idx, "classic")}
                    className="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    Classic Veto
                  </button>
                  <button
                    type="button"
                    disabled={creatingVetoIdx !== null}
                    onClick={() => handleStartVeto(split, idx, "premier")}
                    className="flex-1 rounded-lg bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/40 transition hover:bg-amber-500/30 disabled:opacity-50"
                  >
                    Premier Veto
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
