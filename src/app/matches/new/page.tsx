"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, FileText, PlusCircle, Check } from "lucide-react";
import type { MapEntry, PlayerWithStats } from "@/types/db";

interface ManualRow {
  player_id: string;
  nickname: string;
  team: "A" | "B";
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  play_weight: number;
}

export default function NewMatchPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"manual" | "upload">("manual");
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [maps, setMaps] = useState<MapEntry[]>([]);

  // Manual form state
  const [mapName, setMapName] = useState("de_mirage");
  const [teamAScore, setTeamAScore] = useState(13);
  const [teamBScore, setTeamBScore] = useState(9);
  const [autoConfirm, setAutoConfirm] = useState(true);
  const [rows, setRows] = useState<ManualRow[]>([]);

  // Log upload state
  const [logText, setLogText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/players").then((r) => r.json()),
      fetch("/api/map-pools").then((r) => r.json()),
    ]).then(([pData, mData]) => {
      setPlayers(pData.players || []);
      const pools = mData.mapPools;
      if (pools) {
        setMaps([...pools.active_duty, ...pools.reserve]);
      }
    });
  }, []);

  function addPlayerToTeam(player: PlayerWithStats, team: "A" | "B") {
    setRows((prev) => {
      const existing = prev.find((r) => r.player_id === player.id);
      if (existing) {
        return prev.map((r) =>
          r.player_id === player.id ? { ...r, team } : r
        );
      }
      return [
        ...prev,
        {
          player_id: player.id,
          nickname: player.nickname,
          team,
          kills: 0,
          deaths: 0,
          assists: 0,
          damage: 0,
          play_weight: 1.0,
        },
      ];
    });
  }

  function removeRow(playerId: string) {
    setRows((prev) => prev.filter((r) => r.player_id !== playerId));
  }

  function updateRow(
    playerId: string,
    field: "kills" | "deaths" | "assists" | "damage" | "play_weight",
    value: number
  ) {
    setRows((prev) =>
      prev.map((r) => (r.player_id === playerId ? { ...r, [field]: value } : r))
    );
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          map_name: mapName,
          team_a_score: teamAScore,
          team_b_score: teamBScore,
          auto_confirm: autoConfirm,
          participants: rows,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save match");
      router.push("/matches");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving match");
    } finally {
      setSubmitting(false);
    }
  }

  function handleFileRead(file: File) {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setLogText(String(reader.result ?? ""));
    };
    reader.readAsText(file);
  }

  async function handleLogUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!logText.trim()) {
      setError("Drop a .log / console.log file or paste log lines first.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "log_upload",
          logText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to parse log");
      router.push("/matches");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  const assignedIds = new Set(rows.map((r) => r.player_id));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <PlusCircle className="h-6 w-6 text-amber-400" />
        <div>
          <h1 className="text-xl font-bold text-white">Log a Match</h1>
          <p className="text-xs text-slate-400">
            Enter a scoreboard manually or drag-and-drop a CS2 `.log` / `console.log` file.
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex rounded-xl border border-slate-800 bg-[#121722] p-1">
        <button
          type="button"
          onClick={() => setTab("manual")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "manual"
              ? "bg-amber-500 text-slate-950"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <FileText className="h-4 w-4" />
          Manual Scoreboard
        </button>
        <button
          type="button"
          onClick={() => setTab("upload")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "upload"
              ? "bg-amber-500 text-slate-950"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Upload className="h-4 w-4" />
          Drag & Drop .log File
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {error}
        </p>
      )}

      {tab === "manual" ? (
        <form onSubmit={handleManualSubmit} className="space-y-6">
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#121722] p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Map
              </label>
              <select
                value={mapName}
                onChange={(e) => setMapName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                {maps.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name} ({m.slug})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-cyan-400">
                Team A (CT) Score
              </label>
              <input
                type="number"
                min={0}
                value={teamAScore}
                onChange={(e) => setTeamAScore(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-orange-400">
                Team B (T) Score
              </label>
              <input
                type="number"
                min={0}
                value={teamBScore}
                onChange={(e) => setTeamBScore(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
          </div>

          {/* Quick Player Picker */}
          <div className="rounded-xl border border-slate-800 bg-[#121722] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-white">
              Assign Players to Teams
            </h2>
            <div className="flex flex-wrap gap-2">
              {players.map((p) => {
                const assigned = assignedIds.has(p.id);
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs ${
                      assigned
                        ? "border-slate-700 bg-slate-900/40 opacity-50"
                        : "border-slate-700 bg-slate-900 text-slate-200"
                    }`}
                  >
                    <span className="mr-1 font-medium">{p.nickname}</span>
                    <button
                      type="button"
                      onClick={() => addPlayerToTeam(p, "A")}
                      className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-semibold text-cyan-300 hover:bg-cyan-500/30"
                    >
                      +A
                    </button>
                    <button
                      type="button"
                      onClick={() => addPlayerToTeam(p, "B")}
                      className="rounded bg-orange-500/20 px-1.5 py-0.5 font-semibold text-orange-300 hover:bg-orange-500/30"
                    >
                      +B
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Scoreboard Table */}
          {rows.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#121722]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-900/60 uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">Team</th>
                      <th className="px-3 py-2.5">Player</th>
                      <th className="px-2 py-2.5 text-right">K</th>
                      <th className="px-2 py-2.5 text-right">D</th>
                      <th className="px-2 py-2.5 text-right">A</th>
                      <th className="px-2 py-2.5 text-right">DMG</th>
                      <th className="px-2 py-2.5 text-right">Weight</th>
                      <th className="px-3 py-2.5 text-right"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {rows.map((r) => (
                      <tr key={r.player_id}>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-2 py-0.5 font-semibold ${
                              r.team === "A"
                                ? "bg-cyan-500/20 text-cyan-300"
                                : "bg-orange-500/20 text-orange-300"
                            }`}
                          >
                            Team {r.team}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-medium text-white">
                          {r.nickname}
                        </td>
                        {(["kills", "deaths", "assists", "damage"] as const).map(
                          (field) => (
                            <td key={field} className="px-2 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                value={r[field]}
                                onChange={(e) =>
                                  updateRow(
                                    r.player_id,
                                    field,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-white"
                              />
                            </td>
                          )
                        )}
                        <td className="px-2 py-2 text-right">
                          <input
                            type="number"
                            min={0.1}
                            max={1}
                            step={0.1}
                            value={r.play_weight}
                            onChange={(e) =>
                              updateRow(
                                r.player_id,
                                "play_weight",
                                Number(e.target.value)
                              )
                            }
                            className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-white"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeRow(r.player_id)}
                            className="text-rose-400 hover:text-rose-300"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={autoConfirm}
                onChange={(e) => setAutoConfirm(e.target.checked)}
                className="accent-amber-500"
              />
              Confirm & apply OpenSkill rating update immediately
            </label>

            <button
              type="submit"
              disabled={submitting || rows.length < 2}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              {submitting ? "Saving..." : "Save Match"}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleLogUpload} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFileRead(file);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
              dragging
                ? "border-amber-400 bg-amber-500/10"
                : "border-slate-700 bg-[#121722]"
            }`}
          >
            <Upload className="h-8 w-8 text-amber-400" />
            <p className="mt-2 text-sm font-medium text-white">
              {fileName
                ? `Loaded: ${fileName}`
                : "Drag & drop a CS2 .log or console.log file here"}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Parsed with cs2-log-parser. Starts cleanly at Match_Start and maps players by SteamID64.
            </p>
            <label className="mt-4 cursor-pointer rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700">
              Browse Files
              <input
                type="file"
                accept=".log,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileRead(file);
                }}
              />
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Or paste raw CS2 server log lines directly
            </label>
            <textarea
              rows={8}
              value={logText}
              onChange={(e) => setLogText(e.target.value)}
              placeholder='L 12/18/2026 - 20:00:00: World triggered "Match_Start" on "de_mirage"...'
              className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 font-mono text-xs text-slate-200 placeholder-slate-600 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !logText.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-40"
          >
            <Upload className="h-4 w-4" />
            {submitting ? "Parsing log..." : "Parse & Create Pending Match"}
          </button>
        </form>
      )}
    </div>
  );
}
