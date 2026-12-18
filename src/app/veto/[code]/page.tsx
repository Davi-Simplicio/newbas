"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  Ban,
  CheckCircle2,
  Copy,
  Check,
  Radio,
  RotateCcw,
  Terminal,
  Shield,
  Sparkles,
} from "lucide-react";
import type { PlayerWithStats, VetoRoom } from "@/types/db";
import { generateCs2Commands } from "@/lib/cs2-commands";

export default function VetoRoomPage() {
  const params = useParams<{ code: string }>();
  const code = params.code;

  const [room, setRoom] = useState<VetoRoom | null>(null);
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [selectedIdentityId, setSelectedIdentityId] = useState<string>("");
  const [connected, setConnected] = useState(false);
  const [enableCstv, setEnableCstv] = useState(false);
  const [copiedCmds, setCopiedCmds] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);

  useEffect(() => {
    fetch("/api/players")
      .then((r) => r.json())
      .then((d) => setPlayers(d.players || []));
  }, []);

  useEffect(() => {
    if (!code) return;

    // Initial fetch
    fetch(`/api/veto/${code}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Room not found"))))
      .then((d) => setRoom(d.room))
      .catch((err) => setError(err.message));

    // Real-time SSE subscription
    const es = new EventSource(`/api/veto/${code}/events`);
    es.onopen = () => setConnected(true);
    es.onmessage = (ev) => {
      try {
        const updated = JSON.parse(ev.data) as VetoRoom;
        setRoom(updated);
      } catch {
        // Ignore non-JSON pings
      }
    };
    es.onerror = () => setConnected(false);

    return () => {
      es.close();
    };
  }, [code]);

  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  const captainA = room?.captain_a_id ? playerMap.get(room.captain_a_id) : null;
  const captainB = room?.captain_b_id ? playerMap.get(room.captain_b_id) : null;
  const currentUser = selectedIdentityId
    ? playerMap.get(selectedIdentityId)
    : null;

  const canActNow = useMemo(() => {
    if (!room || room.state.phase === "completed") return false;
    const expectedCaptainId =
      room.state.turnTeam === "A" ? room.captain_a_id : room.captain_b_id;
    if (!expectedCaptainId) return true; // Open mode
    return selectedIdentityId === expectedCaptainId;
  }, [room, selectedIdentityId]);

  const cs2Commands = useMemo(() => {
    if (!room?.decider_map) return "";
    const teamANames = (room.state.teamAIds || [])
      .map((id) => playerMap.get(id)?.nickname)
      .filter((n): n is string => Boolean(n));
    const teamBNames = (room.state.teamBIds || [])
      .map((id) => playerMap.get(id)?.nickname)
      .filter((n): n is string => Boolean(n));

    return generateCs2Commands({
      mapSlug: room.decider_map,
      enableCstv,
      teamANames,
      teamBNames,
    });
  }, [room, enableCstv, playerMap]);

  async function handleMapClick(mapSlug: string) {
    if (!room || acting || !canActNow) return;
    setActing(true);
    setError(null);
    try {
      const res = await fetch(`/api/veto/${code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mapSlug,
          actorPlayerId: selectedIdentityId || null,
          actorName: currentUser?.nickname || `Team ${room.state.turnTeam}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action rejected");
      setRoom(data.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply action");
    } finally {
      setActing(false);
    }
  }

  async function handleReset() {
    if (!confirm("Reset this veto room from scratch?")) return;
    const res = await fetch(`/api/veto/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    if (res.ok) {
      const data = await res.json();
      setRoom(data.room);
    }
  }

  function copyText(text: string, which: "cmds" | "link") {
    navigator.clipboard.writeText(text);
    if (which === "cmds") {
      setCopiedCmds(true);
      setTimeout(() => setCopiedCmds(false), 2000);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  }

  if (!room) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#121722] p-8 text-center">
        <p className="text-sm text-slate-400">
          {error ? error : "Loading veto room..."}
        </p>
      </div>
    );
  }

  const deciderEntry = room.map_pool.find((m) => m.slug === room.decider_map);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#121722] p-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-medium">
            <Radio
              className={`h-3.5 w-3.5 ${
                connected ? "animate-pulse text-emerald-400" : "text-slate-500"
              }`}
            />
            <span className={connected ? "text-emerald-300" : "text-slate-400"}>
              {connected ? "Live Sync" : "Reconnecting"}
            </span>
          </div>
          <div>
            <h1 className="font-mono text-lg font-bold text-white">
              Room #{room.code}
            </h1>
            <p className="text-xs text-slate-400">
              Mode:{" "}
              <span className="font-semibold uppercase text-amber-300">
                {room.mode === "premier"
                  ? "Premier (1-2-1 + Random Draw)"
                  : "Classic Alternating Bans"}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedIdentityId}
            onChange={(e) => setSelectedIdentityId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          >
            <option value="">Spectating (Pick your name)</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nickname}
                {p.id === room.captain_a_id
                  ? " (Captain A)"
                  : p.id === room.captain_b_id
                    ? " (Captain B)"
                    : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => copyText(window.location.href, "link")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedLink ? "Link Copied" : "Share Link"}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Turn / Decider Banner */}
      {room.state.phase === "completed" && deciderEntry ? (
        <div className="rounded-2xl border border-emerald-500/50 bg-emerald-500/10 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Sparkles className="h-7 w-7 text-emerald-400" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Decider Map Locked
                </p>
                <h2 className="text-2xl font-bold text-white">
                  {deciderEntry.name}{" "}
                  <span className="font-mono text-base font-normal text-emerald-300/80">
                    ({deciderEntry.slug})
                  </span>
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyText(cs2Commands, "cmds")}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              {copiedCmds ? (
                <Check className="h-4 w-4" />
              ) : (
                <Terminal className="h-4 w-4" />
              )}
              {copiedCmds ? "Copied CS2 Commands!" : "Copy CS2 Commands"}
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-slate-800 bg-[#0b0e14] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Host Console Commands
              </span>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={enableCstv}
                  onChange={(e) => setEnableCstv(e.target.checked)}
                  className="accent-emerald-500"
                />
                Include CSTV demo recording (`tv_enable 1`)
              </label>
            </div>
            <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-emerald-300">
              {cs2Commands}
            </pre>
          </div>
        </div>
      ) : (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
            room.state.turnTeam === "A"
              ? "border-cyan-500/40 bg-cyan-500/10"
              : "border-orange-500/40 bg-orange-500/10"
          }`}
        >
          <div className="flex items-center gap-3">
            <Shield
              className={`h-5 w-5 ${
                room.state.turnTeam === "A" ? "text-cyan-400" : "text-orange-400"
              }`}
            />
            <div>
              <p className="text-sm font-bold text-white">
                Team {room.state.turnTeam}{" "}
                {room.state.turnTeam === "A" && captainA
                  ? `(${captainA.nickname})`
                  : room.state.turnTeam === "B" && captainB
                    ? `(${captainB.nickname})`
                    : ""}
                {" — "}
                {room.state.turnAction === "ban"
                  ? "BAN 1 Map"
                  : `PICK ${room.state.remainingPicksThisTurn} Map${
                      room.state.remainingPicksThisTurn > 1 ? "s" : ""
                    }`}
              </p>
              <p className="text-xs text-slate-300">
                {canActNow
                  ? "Click a map card below to submit your choice."
                  : `Waiting for Team ${room.state.turnTeam}'s captain to act (select your name above if you are captain).`}
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {error}
        </p>
      )}

      {/* Map Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {room.map_pool.map((m) => {
          const isBanned = room.state.bannedMaps.includes(m.slug);
          const isPicked = room.state.pickedMaps.includes(m.slug);
          const isDecider = room.decider_map === m.slug;
          const isAvailable =
            !isBanned && !isPicked && room.state.phase !== "completed";

          return (
            <button
              key={m.slug}
              type="button"
              disabled={!isAvailable || !canActNow || acting}
              onClick={() => handleMapClick(m.slug)}
              className={`group relative flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                isDecider
                  ? "border-emerald-400 bg-emerald-500/15 ring-2 ring-emerald-400/40"
                  : isBanned
                    ? "border-rose-900/50 bg-slate-900/40 opacity-50"
                    : isPicked
                      ? "border-amber-500/60 bg-amber-500/10"
                      : isAvailable && canActNow
                        ? "border-slate-700 bg-[#121722] hover:border-amber-400 hover:bg-slate-800/80"
                        : "border-slate-800 bg-[#121722]/70"
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3
                    className={`text-base font-bold ${
                      isBanned ? "line-through text-slate-500" : "text-white"
                    }`}
                  >
                    {m.name}
                  </h3>
                  <p className="font-mono text-xs text-slate-500">{m.slug}</p>
                </div>
                {isDecider ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                ) : isBanned ? (
                  <Ban className="h-5 w-5 text-rose-500" />
                ) : isPicked ? (
                  <Check className="h-5 w-5 text-amber-400" />
                ) : null}
              </div>

              <div className="mt-4">
                {isDecider ? (
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold uppercase text-emerald-300">
                    Decider
                  </span>
                ) : isBanned ? (
                  <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-rose-400">
                    Banned
                  </span>
                ) : isPicked ? (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-300">
                    Picked (Pool of 4)
                  </span>
                ) : isAvailable && canActNow ? (
                  <span className="text-xs font-medium text-amber-400 opacity-80 group-hover:opacity-100">
                    Click to {room.state.turnAction?.toUpperCase()}
                  </span>
                ) : (
                  <span className="text-xs text-slate-500">Available</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Action Log */}
      {room.state.actions.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#121722] p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Veto Timeline
          </h3>
          <ol className="space-y-1.5 text-xs">
            {room.state.actions.map((a) => {
              const mapName =
                room.map_pool.find((m) => m.slug === a.mapSlug)?.name ?? a.mapSlug;
              return (
                <li
                  key={a.step}
                  className="flex items-center justify-between rounded bg-slate-900/60 px-3 py-2"
                >
                  <span>
                    <span className="mr-2 font-mono text-slate-500">
                      #{a.step}
                    </span>
                    <span
                      className={
                        a.team === "A"
                          ? "font-semibold text-cyan-400"
                          : a.team === "B"
                            ? "font-semibold text-orange-400"
                            : "font-semibold text-emerald-400"
                      }
                    >
                      {a.team === "SERVER"
                        ? "Server Random Draw"
                        : `Team ${a.team}${a.actorName ? ` (${a.actorName})` : ""}`}
                    </span>{" "}
                    <span className="text-slate-400">
                      {a.type === "ban"
                        ? "banned"
                        : a.type === "pick"
                          ? "picked"
                          : "selected"}
                    </span>{" "}
                    <span className="font-semibold text-white">{mapName}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(a.timestamp).toLocaleTimeString()}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
