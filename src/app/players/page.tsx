"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { PlayerWithStats } from "@/types/db";
import { RankBadge } from "@/components/RankBadge";

const TIER_PRESETS = [
  { key: "high", label: "1. Noob (1,400 PTS)" },
  { key: "mid", label: "2. Bagre (1,000 PTS)" },
  { key: "low", label: "3. Newba (800 PTS)" },
] as const;

export default function PlayersPage() {
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [nickname, setNickname] = useState("");
  const [steamId64, setSteamId64] = useState("");
  const [discordId, setDiscordId] = useState("");
  const [seedTier, setSeedTier] = useState<"low" | "mid" | "high">("mid");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNick, setEditNick] = useState("");
  const [editSteam, setEditSteam] = useState("");
  const [editPoints, setEditPoints] = useState("1000");

  async function fetchPlayers() {
    setLoading(true);
    try {
      const res = await fetch("/api/players");
      const data = await res.json();
      setPlayers(data.players || []);
    } catch {
      setError("Failed to load roster.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPlayers();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!nickname.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: nickname.trim(),
          steam_id64: steamId64.trim() || null,
          discord_id: discordId.trim() || null,
          seed_tier: seedTier,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add player");
      setNickname("");
      setSteamId64("");
      setDiscordId("");
      await fetchPlayers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error adding player");
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(p: PlayerWithStats) {
    setEditingId(p.id);
    setEditNick(p.nickname);
    setEditSteam(p.steam_id64 || "");
    setEditPoints(String(p.points));
  }

  async function saveEdit(id: string) {
    setError(null);
    try {
      const res = await fetch(`/api/players/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: editNick.trim(),
          steam_id64: editSteam.trim() || null,
          points: Number(editPoints),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update player");
      setEditingId(null);
      await fetchPlayers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function toggleActive(p: PlayerWithStats) {
    await fetch(`/api/players/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !p.is_active }),
    });
    await fetchPlayers();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this player and their match history entries?")) return;
    await fetch(`/api/players/${id}`, { method: "DELETE" });
    await fetchPlayers();
  }

  async function handleSeedDemo() {
    setError(null);
    const res = await fetch("/api/players/seed", { method: "POST" });
    if (res.ok) {
      await fetchPlayers();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Player Roster</h1>
          <p className="text-xs opacity-70">
            Save each friend&apos;s SteamID64 once so CS2 logs map reliably across name changes.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSeedDemo}
          className="btn btn-sm btn-outline"
        >
          Load 10 Demo Players
        </button>
      </div>

      {/* Add Player Form */}
      <form onSubmit={handleAdd} className="card card-border bg-base-100">
        <div className="card-body gap-3 p-4">
          <h2 className="card-title text-sm">Add Friend to Roster</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              required
              placeholder="Nickname *"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="input input-sm input-bordered w-full"
            />
            <input
              type="text"
              placeholder="SteamID64 or [U:1:...]"
              value={steamId64}
              onChange={(e) => setSteamId64(e.target.value)}
              className="input input-sm input-bordered w-full font-mono"
            />
            <input
              type="text"
              placeholder="Discord ID (optional)"
              value={discordId}
              onChange={(e) => setDiscordId(e.target.value)}
              className="input input-sm input-bordered w-full"
            />
            <select
              value={seedTier}
              onChange={(e) => setSeedTier(e.target.value as "low" | "mid" | "high")}
              className="select select-sm select-bordered w-full"
            >
              {TIER_PRESETS.map((t) => (
                <option key={t.key} value={t.key}>
                  Seed: {t.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-sm btn-primary w-full"
            >
              {submitting ? "Adding..." : "Add Player"}
            </button>
          </div>
          {error && (
            <div role="alert" className="alert alert-error alert-soft py-2 text-xs">
              <span>{error}</span>
            </div>
          )}
        </div>
      </form>

      {/* Roster Table */}
      <div className="card card-border bg-base-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table table-sm table-zebra">
            <thead>
              <tr>
                <th>Nickname</th>
                <th>Rank</th>
                <th>SteamID64</th>
                <th className="text-right">Points</th>
                <th className="text-center">Matches</th>
                <th className="text-center">Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center opacity-60">
                    Loading roster...
                  </td>
                </tr>
              ) : players.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center opacity-60">
                    No players yet. Add your group above or load demo players.
                  </td>
                </tr>
              ) : (
                players.map((p) => {
                  const isEditing = editingId === p.id;
                  return (
                    <tr key={p.id}>
                      <td className="font-semibold">
                        {isEditing ? (
                          <input
                            value={editNick}
                            onChange={(e) => setEditNick(e.target.value)}
                            className="input input-xs input-bordered w-32"
                          />
                        ) : (
                          <Link
                            href={`/players/${p.id}`}
                            className="hover:underline"
                          >
                            {p.nickname}
                          </Link>
                        )}
                      </td>
                      <td>
                        <RankBadge points={p.points} size="xs" />
                      </td>
                      <td className="font-mono text-xs">
                        {isEditing ? (
                          <input
                            value={editSteam}
                            onChange={(e) => setEditSteam(e.target.value)}
                            placeholder="7656119..."
                            className="input input-xs input-bordered w-44 font-mono"
                          />
                        ) : (
                          p.steam_id64 || <span className="opacity-40">Not linked</span>
                        )}
                      </td>
                      <td className="text-right font-mono">
                        {isEditing ? (
                          <input
                            type="number"
                            step="10"
                            value={editPoints}
                            onChange={(e) => setEditPoints(e.target.value)}
                            className="input input-xs input-bordered w-24 text-right font-mono"
                          />
                        ) : (
                          p.points.toLocaleString()
                        )}
                      </td>
                      <td className="text-center font-mono text-xs">
                        {p.matches_played}
                      </td>
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() => toggleActive(p)}
                          className={`badge badge-sm cursor-pointer ${
                            p.is_active ? "badge-success" : "badge-ghost"
                          }`}
                        >
                          {p.is_active ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => saveEdit(p.id)}
                                className="btn btn-xs btn-success"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="btn btn-xs btn-ghost"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <Link
                                href={`/players/${p.id}`}
                                className="btn btn-xs btn-ghost"
                              >
                                Stats
                              </Link>
                              <button
                                type="button"
                                onClick={() => startEdit(p)}
                                className="btn btn-xs btn-ghost"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(p.id)}
                                className="btn btn-xs btn-ghost text-error"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
