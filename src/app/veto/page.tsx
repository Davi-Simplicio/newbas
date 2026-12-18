"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Map as MapIcon, Plus, ArrowRight, Radio } from "lucide-react";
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
      <div className="flex items-center gap-2.5">
        <MapIcon className="h-6 w-6 text-amber-400" />
        <div>
          <h1 className="text-xl font-bold text-white">Real-Time Map Veto</h1>
          <p className="text-xs text-slate-400">
            Share a room link in Discord so everyone watches bans and picks live—no accounts needed.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-white">Create New Veto Room</h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">
              Veto Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("classic")}
                className={`rounded-lg border p-3 text-left transition ${
                  mode === "classic"
                    ? "border-amber-500 bg-amber-500/10 text-white"
                    : "border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-600"
                }`}
              >
                <p className="text-sm font-semibold">Classic Bans</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Team A & B alternate bans until 1 decider map remains.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMode("premier")}
                className={`rounded-lg border p-3 text-left transition ${
                  mode === "premier"
                    ? "border-amber-500 bg-amber-500/10 text-white"
                    : "border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-600"
                }`}
              >
                <p className="text-sm font-semibold">Premier (Rush Hour)</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  A picks 1 → B picks 2 → A picks 1 → server draws 1 of 4.
                </p>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Map Pool (DB-backed)
              </label>
              <select
                value={poolName}
                onChange={(e) =>
                  setPoolName(e.target.value as "active_duty" | "reserve" | "all")
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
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
                <label className="mb-1 block text-xs font-medium text-cyan-400">
                  Team A Captain (Optional)
                </label>
                <select
                  value={captainAId}
                  onChange={(e) => setCaptainAId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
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
                <label className="mb-1 block text-xs font-medium text-orange-400">
                  Team B Captain (Optional)
                </label>
                <select
                  value={captainBId}
                  onChange={(e) => setCaptainBId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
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

        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {creating ? "Creating room..." : "Open Veto Room"}
        </button>
      </form>

      {/* Recent Veto Rooms */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Recent Veto Rooms
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((r) => (
            <Link
              key={r.code}
              href={`/veto/${r.code}`}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#121722] p-4 transition hover:border-amber-500/40"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-white">
                    /veto/{r.code}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                    {r.mode}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {r.decider_map ? (
                    <span className="text-emerald-400">
                      Decider: {r.decider_map}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Radio className="h-3 w-3 animate-pulse" /> In progress
                    </span>
                  )}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500" />
            </Link>
          ))}
          {rooms.length === 0 && (
            <p className="text-sm text-slate-500">No veto rooms created yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
