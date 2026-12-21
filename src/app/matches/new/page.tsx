"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import type { MapEntry, PlayerWithStats } from "@/types/db";

interface ManualRow {
  player_id: string;
  nickname: string;
  team: "A" | "B";
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  headshots: number;
  play_weight: number;
}

export default function NewMatchPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"manual" | "upload">("manual");
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [maps, setMaps] = useState<MapEntry[]>([]);

  const [mapName, setMapName] = useState("de_mirage");
  const [teamAScore, setTeamAScore] = useState(13);
  const [teamBScore, setTeamBScore] = useState(9);
  const [autoConfirm, setAutoConfirm] = useState(true);
  const [rows, setRows] = useState<ManualRow[]>([]);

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
          headshots: 0,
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
    field: "kills" | "deaths" | "assists" | "damage" | "headshots" | "play_weight",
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
      <div>
        <h1 className="text-xl font-bold">Log a Match</h1>
        <p className="text-xs opacity-70">
          Enter a scoreboard manually or upload a CS2 .log / console.log file.
        </p>
      </div>

      {/* Mode Switcher */}
      <div role="tablist" className="tabs tabs-box w-fit">
        <button
          type="button"
          role="tab"
          onClick={() => setTab("manual")}
          className={`tab ${tab === "manual" ? "tab-active" : ""}`}
        >
          Manual Scoreboard
        </button>
        <button
          type="button"
          role="tab"
          onClick={() => setTab("upload")}
          className={`tab ${tab === "upload" ? "tab-active" : ""}`}
        >
          Upload .log File
        </button>
      </div>

      {error && (
        <div role="alert" className="alert alert-error alert-soft py-2 text-xs">
          <span>{error}</span>
        </div>
      )}

      {tab === "manual" ? (
        <form onSubmit={handleManualSubmit} className="space-y-6">
          <div className="card card-border bg-base-100">
            <div className="card-body grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold opacity-70">
                  Map
                </label>
                <select
                  value={mapName}
                  onChange={(e) => setMapName(e.target.value)}
                  className="select select-sm select-bordered w-full"
                >
                  {maps.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.name} ({m.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-info">
                  Team A (CT) Score
                </label>
                <input
                  type="number"
                  min={0}
                  value={teamAScore}
                  onChange={(e) => setTeamAScore(Number(e.target.value))}
                  className="input input-sm input-bordered w-full font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-warning">
                  Team B (T) Score
                </label>
                <input
                  type="number"
                  min={0}
                  value={teamBScore}
                  onChange={(e) => setTeamBScore(Number(e.target.value))}
                  className="input input-sm input-bordered w-full font-mono"
                />
              </div>
            </div>
          </div>

          <div className="card card-border bg-base-100">
            <div className="card-body gap-3 p-4">
              <h2 className="card-title text-sm">Assign Players to Teams</h2>
              <div className="flex flex-wrap gap-2">
                {players.map((p) => {
                  const assigned = assignedIds.has(p.id);
                  return (
                    <div
                      key={p.id}
                      className={`join border border-base-300 rounded ${
                        assigned ? "opacity-50" : ""
                      }`}
                    >
                      <span className="join-item flex items-center bg-base-200 px-2.5 text-xs font-medium">
                        {p.nickname}
                      </span>
                      <button
                        type="button"
                        onClick={() => addPlayerToTeam(p, "A")}
                        className="btn btn-xs btn-info btn-soft join-item"
                      >
                        +A
                      </button>
                      <button
                        type="button"
                        onClick={() => addPlayerToTeam(p, "B")}
                        className="btn btn-xs btn-warning btn-soft join-item"
                      >
                        +B
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {rows.length > 0 && (
            <div className="card card-border bg-base-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="table table-xs">
                  <thead>
                    <tr>
                      <th>Team</th>
                      <th>Player</th>
                      <th className="text-right">K</th>
                      <th className="text-right">D</th>
                      <th className="text-right">A</th>
                      <th className="text-right">DMG</th>
                      <th className="text-right">HS</th>
                      <th className="text-right">Weight</th>
                      <th className="text-right"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.player_id}>
                        <td>
                          <span
                            className={`badge badge-sm ${
                              r.team === "A" ? "badge-info" : "badge-warning"
                            }`}
                          >
                            Team {r.team}
                          </span>
                        </td>
                        <td className="font-semibold">{r.nickname}</td>
                        {(
                          ["kills", "deaths", "assists", "damage", "headshots"] as const
                        ).map((field) => (
                          <td key={field} className="text-right">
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
                              className="input input-xs input-bordered w-16 text-right font-mono"
                            />
                          </td>
                        ))}
                        <td className="text-right">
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
                            className="input input-xs input-bordered w-16 text-right font-mono"
                          />
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => removeRow(r.player_id)}
                            className="btn btn-xs btn-ghost text-error"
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
            <label className="label cursor-pointer gap-2 p-0">
              <input
                type="checkbox"
                checked={autoConfirm}
                onChange={(e) => setAutoConfirm(e.target.checked)}
                className="checkbox checkbox-xs checkbox-primary"
              />
              <span className="label-text text-xs">
                Confirm & apply OpenSkill rating update immediately
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting || rows.length < 2}
              className="btn btn-primary btn-sm"
            >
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
            className={`card card-border border-dashed bg-base-100 ${
              dragging ? "border-primary" : "border-base-content/30"
            }`}
          >
            <div className="card-body items-center text-center py-8">
              <p className="font-semibold text-sm">
                {fileName
                  ? `Loaded: ${fileName}`
                  : "Drag & drop a CS2 .log or console.log file here"}
              </p>
              <p className="text-xs opacity-65">
                Parsed with cs2-log-parser. Starts at Match_Start and maps players by SteamID64.
              </p>
              <label className="btn btn-sm btn-outline mt-3">
                <Upload className="h-4 w-4 stroke-[1.75]" />
                Choose file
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
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold opacity-70">
              Or paste raw CS2 server log lines directly
            </label>
            <textarea
              rows={8}
              value={logText}
              onChange={(e) => setLogText(e.target.value)}
              placeholder='L 12/18/2026 - 20:00:00: World triggered "Match_Start" on "de_mirage"...'
              className="textarea textarea-bordered w-full font-mono text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !logText.trim()}
            className="btn btn-primary btn-sm"
          >
            {submitting ? "Parsing log..." : "Parse & Create Pending Match"}
          </button>
        </form>
      )}
    </div>
  );
}
