"use client";

import { useEffect, useState } from "react";
import {
  UserPlus,
  Trash2,
  Edit3,
  Check,
  X,
  Sparkles,
  Users,
} from "lucide-react";
import type { PlayerWithStats } from "@/types/db";

const TIER_PRESETS = [
  { key: "low", label: "Low (μ=18)", mu: 18 },
  { key: "mid", label: "Mid (μ=25)", mu: 25 },
  { key: "high", label: "High (μ=32)", mu: 32 },
] as const;

export default function PlayersPage() {
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add form state
  const [nickname, setNickname] = useState("");
  const [steamId64, setSteamId64] = useState("");
  const [discordId, setDiscordId] = useState("");
  const [seedTier, setSeedTier] = useState<"low" | "mid" | "high">("mid");
  const [submitting, setSubmitting] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNick, setEditNick] = useState("");
  const [editSteam, setEditSteam] = useState("");
  const [editMu, setEditMu] = useState("25");
  const [editSigma, setEditSigma] = useState("8.333");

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
    setEditMu(String(p.mu));
    setEditSigma(String(p.sigma));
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
          mu: Number(editMu),
          sigma: Number(editSigma),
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
        <div className="flex items-center gap-2.5">
          <Users className="h-6 w-6 text-amber-400" />
          <div>
            <h1 className="text-xl font-bold text-white">Player Roster</h1>
            <p className="text-xs text-slate-400">
              Save each friend&apos;s SteamID64 once so CS2 logs map reliably across name changes.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSeedDemo}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          Load 10 Demo Players
        </button>
      </div>

      {/* Add Player Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-800 bg-[#121722] p-4"
      >
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
          <UserPlus className="h-4 w-4 text-amber-400" />
          Add Friend to Roster
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            required
            placeholder="Nickname *"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
          <input
            type="text"
            placeholder="SteamID64 or [U:1:...]"
            value={steamId64}
            onChange={(e) => setSteamId64(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Discord ID (optional)"
            value={discordId}
            onChange={(e) => setDiscordId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
          <select
            value={seedTier}
            onChange={(e) => setSeedTier(e.target.value as "low" | "mid" | "high")}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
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
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            {submitting ? "Adding..." : "Add Player"}
          </button>
        </div>
        {error && (
          <p className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}
      </form>

      {/* Roster Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#121722]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Nickname</th>
                <th className="px-4 py-3">SteamID64</th>
                <th className="px-4 py-3 text-right">μ (Skill)</th>
                <th className="px-4 py-3 text-right">σ (Uncert.)</th>
                <th className="px-4 py-3 text-center">Matches</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading roster...
                  </td>
                </tr>
              ) : players.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No players yet. Add your group above or load demo players.
                  </td>
                </tr>
              ) : (
                players.map((p) => {
                  const isEditing = editingId === p.id;
                  return (
                    <tr key={p.id} className="hover:bg-slate-800/35">
                      <td className="px-4 py-3 font-medium text-white">
                        {isEditing ? (
                          <input
                            value={editNick}
                            onChange={(e) => setEditNick(e.target.value)}
                            className="w-36 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-sm text-white"
                          />
                        ) : (
                          p.nickname
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-300">
                        {isEditing ? (
                          <input
                            value={editSteam}
                            onChange={(e) => setEditSteam(e.target.value)}
                            placeholder="7656119..."
                            className="w-44 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-white"
                          />
                        ) : (
                          p.steam_id64 || (
                            <span className="text-slate-600">Not linked</span>
                          )
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-amber-300">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.1"
                            value={editMu}
                            onChange={(e) => setEditMu(e.target.value)}
                            className="w-20 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-right text-xs text-white"
                          />
                        ) : (
                          p.mu.toFixed(2)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-400">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.1"
                            value={editSigma}
                            onChange={(e) => setEditSigma(e.target.value)}
                            className="w-20 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-right text-xs text-white"
                          />
                        ) : (
                          p.sigma.toFixed(2)
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs text-slate-300">
                        {p.matches_played}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleActive(p)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            p.is_active
                              ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {p.is_active ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => saveEdit(p.id)}
                                className="rounded bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30"
                                title="Save"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded bg-slate-800 p-1.5 text-slate-400 hover:bg-slate-700"
                                title="Cancel"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(p)}
                                className="rounded bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                                title="Edit"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(p.id)}
                                className="rounded bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25"
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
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
