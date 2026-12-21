"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PlayerWithStats, VetoRoom } from "@/types/db";

export default function VetoIndexPage() {
  const router = useRouter();
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [rooms, setRooms] = useState<VetoRoom[]>([]);
  const [mode, setMode] = useState<"classic" | "premier">("classic");
  const [poolName, setPoolName] = useState<"active_duty" | "reserve" | "all">("active_duty");
  const [captainAId, setCaptainAId] = useState<string>("");
  const [captainBId, setCaptainBId] = useState<string>("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/players").then((r) => r.json()),
      fetch("/api/veto").then((r) => r.json()),
    ]).then(([pData, vData]) => {
      setPlayers(pData.players || []);
      setRooms(vData.rooms || []);
    });
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/veto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          poolName,
          captainAId: captainAId || null,
          captainBId: captainBId || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.room?.code) {
        router.push(`/veto/${data.room.code}`);
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Map Veto</h1>
        <p className="text-xs opacity-70">
          Share a room link in Discord so everyone watches bans and picks live—no accounts required.
        </p>
      </div>

      <form onSubmit={handleCreate} className="card card-border bg-base-100">
        <div className="card-body gap-4 p-5">
          <h2 className="card-title text-sm">Create New Veto Room</h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-semibold opacity-70">
                Veto Format
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("classic")}
                  className={`btn h-auto flex-col items-start py-3 text-left ${
                    mode === "classic" ? "btn-primary" : "btn-outline border-base-300"
                  }`}
                >
                  <span className="text-sm font-bold">Classic Bans</span>
                  <span className="text-[11px] font-normal opacity-80">
                    Alternate bans until 1 decider map remains.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("premier")}
                  className={`btn h-auto flex-col items-start py-3 text-left ${
                    mode === "premier" ? "btn-primary" : "btn-outline border-base-300"
                  }`}
                >
                  <span className="text-sm font-bold">Premier</span>
                  <span className="text-[11px] font-normal opacity-80">
                    A picks 1 → B picks 2 → A picks 1 → random draw.
                  </span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold opacity-70">
                  Map Pool
                </label>
                <select
                  value={poolName}
                  onChange={(e) =>
                    setPoolName(e.target.value as "active_duty" | "reserve" | "all")
                  }
                  className="select select-sm select-bordered w-full"
                >
                  <option value="active_duty">
                    Active Duty (7 maps: Ancient, Anubis, Cache, Dust II, Inferno, Mirage, Nuke)
                  </option>
                  <option value="reserve">
                    Reserve / Classic (6 maps: Cobblestone, Overpass, Train, Vertigo, Office, Italy)
                  </option>
                  <option value="all">All Maps (13 maps)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-info">
                    Team A Captain
                  </label>
                  <select
                    value={captainAId}
                    onChange={(e) => setCaptainAId(e.target.value)}
                    className="select select-sm select-bordered w-full"
                  >
                    <option value="">Open (Anyone)</option>
                    {players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nickname}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-warning">
                    Team B Captain
                  </label>
                  <select
                    value={captainBId}
                    onChange={(e) => setCaptainBId(e.target.value)}
                    className="select select-sm select-bordered w-full"
                  >
                    <option value="">Open (Anyone)</option>
                    {players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nickname}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="card-actions">
            <button
              type="submit"
              disabled={creating}
              className="btn btn-primary btn-sm"
            >
              {creating ? "Creating room..." : "Open Veto Room"}
            </button>
          </div>
        </div>
      </form>

      {/* Recent Veto Rooms */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-60">
          Recent Veto Rooms
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((r) => (
            <Link
              key={r.code}
              href={`/veto/${r.code}`}
              className="card card-border bg-base-100 transition hover:border-primary"
            >
              <div className="card-body flex-row items-center justify-between p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold">
                      /veto/{r.code}
                    </span>
                    <span className="badge badge-xs badge-neutral uppercase">
                      {r.mode}
                    </span>
                  </div>
                  <p className="mt-1 text-xs opacity-75">
                    {r.decider_map ? (
                      <span className="text-success">Decider: {r.decider_map}</span>
                    ) : (
                      <span className="text-warning">In progress</span>
                    )}
                  </p>
                </div>
                <span className="text-xs opacity-50">Open →</span>
              </div>
            </Link>
          ))}
          {rooms.length === 0 && (
            <p className="text-sm opacity-60">No veto rooms created yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
