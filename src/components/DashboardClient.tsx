"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Shuffle } from "lucide-react";
import type { Match, PlayerWithStats } from "@/types/db";
import type { TeamSplit } from "@/lib/balancer";
import { RANKS } from "@/lib/ranks";
import { RankBadge, RankCard } from "@/components/RankBadge";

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
      setError(err instanceof Error ? err.message : "Failed to load sample roster");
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

  async function handleStartVeto(
    split: TeamSplit,
    idx: number,
    mode: "classic" | "premier"
  ) {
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
      {/* Pending Match Review Notice */}
      {pendingMatches.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded border border-warning/40 bg-base-100 px-4 py-3"
        >
          <div>
            <p className="text-sm font-semibold text-warning">
              {pendingMatches.length} match
              {pendingMatches.length > 1 ? "es" : ""} pending confirmation
            </p>
            <p className="text-xs text-base-content/65">
              Verify scores and confirm to apply OpenSkill rating updates.
            </p>
          </div>
          <Link href="/matches" className="btn btn-sm btn-neutral">
            Review
            <ArrowUpRight className="h-4 w-4 stroke-[1.75]" />
          </Link>
        </div>
      )}

      {/* Empty State */}
      {players.length === 0 && (
        <div className="rounded border border-base-300 bg-base-100 p-6">
          <h2 className="text-base font-semibold">No players in roster</h2>
          <p className="mt-1 text-sm text-base-content/65">
            Add players manually or load 10 sample players to test team splitting and veto rooms.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={handleSeedDemo}
              disabled={seeding}
              className="btn btn-primary btn-sm"
            >
              {seeding ? "Loading..." : "Load 10 sample players"}
            </button>
            <Link href="/players" className="btn btn-outline btn-sm">
              Open roster
            </Link>
          </div>
        </div>
      )}

      {/* Primary Workspace: Standings + Lobby Balancer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Standings + Rank Tiers */}
        <section className="space-y-6 lg:col-span-7">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h1 className="text-lg font-bold tracking-tight">Standings</h1>
              <Link
                href="/players"
                className="text-xs font-medium text-base-content/60 hover:text-base-content"
              >
                Edit roster
              </Link>
            </div>

            <div className="overflow-hidden rounded border border-base-300 bg-base-100">
              <div className="overflow-x-auto">
                <table className="table table-sm">
                  <thead>
                    <tr className="border-b border-base-300 text-[11px] uppercase tracking-wider text-base-content/55">
                      <th className="w-10">#</th>
                      <th>Player</th>
                      <th>Rank</th>
                      <th className="text-right">PTS</th>
                      <th className="text-right">W–L</th>
                      <th className="text-right">WR</th>
                      <th className="text-right">K/D</th>
                    </tr>
                  </thead>
                  <tbody>
                    {players.map((p, i) => {
                      const decided = p.wins + p.losses;
                      const winPct =
                        decided > 0
                          ? Math.round((p.wins / decided) * 100)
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
                          className="border-b border-base-300/60 last:border-b-0 hover:bg-base-200/70"
                        >
                          <td className="font-mono text-xs text-base-content/50">
                            {i + 1}
                          </td>
                          <td>
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/players/${p.id}`}
                                className="font-medium hover:underline"
                              >
                                {p.nickname}
                              </Link>
                              {!p.is_active && (
                                <span className="rounded-sm bg-base-300 px-1.5 py-0.5 text-[10px] text-base-content/60">
                                  inactive
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <RankBadge points={p.points} size="xs" />
                          </td>
                          <td className="text-right font-mono text-xs font-semibold">
                            {p.points.toLocaleString()}
                          </td>
                          <td className="text-right font-mono text-xs text-base-content/80">
                            {p.wins}–{p.losses}
                            {p.draws > 0 ? `–${p.draws}` : ""}
                          </td>
                          <td className="text-right font-mono text-xs">
                            {winPct !== null ? (
                              <span
                                className={
                                  winPct >= 50 ? "text-success" : "text-error"
                                }
                              >
                                {winPct}%
                              </span>
                            ) : (
                              <span className="text-base-content/40">—</span>
                            )}
                          </td>
                          <td className="text-right font-mono text-xs text-base-content/80">
                            {kd}
                          </td>
                        </tr>
                      );
                    })}
                    {players.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-8 text-center text-xs text-base-content/50"
                        >
                          No players recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Rank Tiers Reference */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/55">
                Rank Tiers
              </h2>
              <span className="font-mono text-[11px] text-base-content/50">
                Win +30 · Loss -25 · Kill +1.5 · Assist +0.5 · Death -1.5 · HS +0.5
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {RANKS.map((rank) => (
                <RankCard key={rank.id} rank={rank} />
              ))}
            </div>
          </div>
        </section>

        {/* Right: Lobby Attendance & Team Split */}
        <section className="space-y-3 lg:col-span-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold tracking-tight">Lobby</h2>
            <span className="font-mono text-xs text-base-content/60">
              {selectedIds.length} selected
            </span>
          </div>

          <div className="rounded border border-base-300 bg-base-100 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="join">
                <button
                  type="button"
                  onClick={() => selectTopN(10)}
                  className="btn btn-xs btn-neutral join-item"
                >
                  5v5
                </button>
                <button
                  type="button"
                  onClick={() => selectTopN(9)}
                  className="btn btn-xs btn-neutral join-item"
                >
                  5v4
                </button>
                <button
                  type="button"
                  onClick={() => selectTopN(8)}
                  className="btn btn-xs btn-neutral join-item"
                >
                  4v4
                </button>
                <button
                  type="button"
                  onClick={() => selectTopN(7)}
                  className="btn btn-xs btn-neutral join-item"
                >
                  4v3
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="btn btn-xs btn-ghost join-item"
                >
                  Clear
                </button>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-base-content/75">
                <input
                  type="checkbox"
                  checked={avoidRepeats}
                  onChange={(e) => setAvoidRepeats(e.target.checked)}
                  className="checkbox checkbox-xs checkbox-primary"
                />
                Avoid recent teammates
              </label>
            </div>

            <div className="grid max-h-72 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
              {activePlayers.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlayer(p.id)}
                    className={`flex items-center justify-between rounded-sm border px-2.5 py-2 text-left text-xs transition-colors ${
                      checked
                        ? "border-primary bg-primary/15 text-base-content"
                        : "border-base-300 bg-base-200/50 text-base-content/70 hover:bg-base-200"
                    }`}
                  >
                    <span className="truncate font-medium">{p.nickname}</span>
                    <span className="ml-2 font-mono text-[11px] opacity-65">
                      {p.points}
                    </span>
                  </button>
                );
              })}
            </div>

            {error && (
              <p className="rounded-sm border border-error/40 bg-error/10 px-3 py-2 text-xs text-error">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleBalance}
              disabled={loading || selectedIds.length < 2 || selectedIds.length > 14}
              className="btn btn-primary btn-sm btn-block"
            >
              <Shuffle className="h-4 w-4 stroke-[1.75]" />
              {loading
                ? "Calculating..."
                : selectedIds.length < 2
                  ? "Select at least 2 players"
                  : `Split ${Math.ceil(selectedIds.length / 2)}v${Math.floor(selectedIds.length / 2)}`}
            </button>
          </div>
        </section>
      </div>

      {/* Balanced Splits Output */}
      {splits.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-base-content/70">
            Recommended Splits
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {splits.map((split, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between gap-4 rounded border border-base-300 bg-base-100 p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-base-content/75">
                      Split #{idx + 1}
                    </span>
                    <span className="font-mono text-xs text-base-content/65">
                      {(split.winProbA * 100).toFixed(1)}% /{" "}
                      {(split.winProbB * 100).toFixed(1)}%
                    </span>
                  </div>

                  <div className="flex h-1.5 w-full overflow-hidden rounded-sm bg-base-300">
                    <div
                      className="bg-info"
                      style={{ width: `${split.winProbA * 100}%` }}
                    />
                    <div
                      className="bg-warning"
                      style={{ width: `${split.winProbB * 100}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase text-info">
                        Team A · {split.avgMuA.toFixed(1)}
                      </p>
                      <ul className="space-y-1 text-xs">
                        {split.teamA.map((p, pIdx) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between rounded-sm bg-base-200 px-2 py-1"
                          >
                            <span className="truncate">
                              {p.nickname}
                              {pIdx === 0 && (
                                <span className="ml-1 text-[10px] text-info">
                                  C
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-[10px] text-base-content/50">
                              {p.mu.toFixed(0)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase text-warning">
                        Team B · {split.avgMuB.toFixed(1)}
                      </p>
                      <ul className="space-y-1 text-xs">
                        {split.teamB.map((p, pIdx) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between rounded-sm bg-base-200 px-2 py-1"
                          >
                            <span className="truncate">
                              {p.nickname}
                              {pIdx === 0 && (
                                <span className="ml-1 text-[10px] text-warning">
                                  C
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-[10px] text-base-content/50">
                              {p.mu.toFixed(0)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-base-300 pt-3">
                  <button
                    type="button"
                    disabled={creatingVetoIdx !== null}
                    onClick={() => handleStartVeto(split, idx, "classic")}
                    className="btn btn-xs btn-neutral"
                  >
                    Classic Veto
                  </button>
                  <button
                    type="button"
                    disabled={creatingVetoIdx !== null}
                    onClick={() => handleStartVeto(split, idx, "premier")}
                    className="btn btn-xs btn-primary"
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
