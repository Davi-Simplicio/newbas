"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Check, Copy, RotateCcw } from "lucide-react";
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

    fetch(`/api/veto/${code}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Room not found"))))
      .then((d) => setRoom(d.room))
      .catch((err) => setError(err.message));

    const es = new EventSource(`/api/veto/${code}/events`);
    es.onopen = () => setConnected(true);
    es.onmessage = (ev) => {
      try {
        const updated = JSON.parse(ev.data) as VetoRoom;
        setRoom(updated);
      } catch {
        // Ignore keepalive pings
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
    if (!expectedCaptainId) return true;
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
      <div className="card card-border bg-base-100">
        <div className="card-body py-10 text-center">
          <p className="text-sm opacity-70">
            {error ? error : "Loading veto room..."}
          </p>
        </div>
      </div>
    );
  }

  const deciderEntry = room.map_pool.find((m) => m.slug === room.decider_map);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="card card-border bg-base-100">
        <div className="card-body flex-row flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <span
              className={`badge badge-sm ${
                connected ? "badge-success" : "badge-ghost"
              }`}
            >
              {connected ? "Live" : "Offline"}
            </span>
            <div>
              <h1 className="font-mono text-lg font-bold">Room #{room.code}</h1>
              <p className="text-xs opacity-70">
                {room.mode === "premier"
                  ? "Premier (1-2-1 + Random Draw)"
                  : "Classic Alternating Bans"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedIdentityId}
              onChange={(e) => setSelectedIdentityId(e.target.value)}
              className="select select-sm select-bordered"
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
              className="btn btn-sm btn-outline"
            >
              {copiedLink ? (
                <Check className="h-4 w-4 stroke-[1.75]" />
              ) : (
                <Copy className="h-4 w-4 stroke-[1.75]" />
              )}
              {copiedLink ? "Copied" : "Copy link"}
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="btn btn-sm btn-ghost"
            >
              <RotateCcw className="h-4 w-4 stroke-[1.75]" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Turn / Decider Banner */}
      {room.state.phase === "completed" && deciderEntry ? (
        <div className="card card-border border-success bg-base-100">
          <div className="card-body gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="badge badge-success badge-sm mb-1">
                  Decider Map Locked
                </span>
                <h2 className="text-2xl font-bold">
                  {deciderEntry.name}{" "}
                  <span className="font-mono text-base font-normal opacity-70">
                    ({deciderEntry.slug})
                  </span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => copyText(cs2Commands, "cmds")}
                className="btn btn-success btn-sm"
              >
                {copiedCmds ? (
                  <Check className="h-4 w-4 stroke-[1.75]" />
                ) : (
                  <Copy className="h-4 w-4 stroke-[1.75]" />
                )}
                {copiedCmds ? "Copied" : "Copy CS2 commands"}
              </button>
            </div>

            <div className="rounded border border-base-300 bg-base-200 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase opacity-70">
                  Host Console Commands
                </span>
                <label className="label cursor-pointer gap-2 p-0">
                  <input
                    type="checkbox"
                    checked={enableCstv}
                    onChange={(e) => setEnableCstv(e.target.checked)}
                    className="checkbox checkbox-xs checkbox-success"
                  />
                  <span className="label-text text-xs">
                    Include CSTV demo recording (tv_enable 1)
                  </span>
                </label>
              </div>
              <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-success">
                {cs2Commands}
              </pre>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="alert"
          className={`alert ${
            room.state.turnTeam === "A" ? "alert-info" : "alert-warning"
          }`}
        >
          <div>
            <h3 className="font-bold">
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
            </h3>
            <p className="text-xs">
              {canActNow
                ? "Click a map card below to submit your choice."
                : `Waiting for Team ${room.state.turnTeam}'s captain to act.`}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="alert alert-error alert-soft py-2 text-xs">
          <span>{error}</span>
        </div>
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
              className={`card card-border text-left transition ${
                isDecider
                  ? "border-success bg-success/10"
                  : isBanned
                    ? "border-base-300 bg-base-200 opacity-45"
                    : isPicked
                      ? "border-warning bg-warning/10"
                      : isAvailable && canActNow
                        ? "border-base-300 bg-base-100 hover:border-primary cursor-pointer"
                        : "border-base-300 bg-base-100 opacity-80"
              }`}
            >
              <div className="card-body justify-between gap-4 p-4">
                <div>
                  <h3
                    className={`text-base font-bold ${
                      isBanned ? "line-through" : ""
                    }`}
                  >
                    {m.name}
                  </h3>
                  <p className="font-mono text-xs opacity-60">{m.slug}</p>
                </div>

                <div>
                  {isDecider ? (
                    <span className="badge badge-success badge-sm">Decider</span>
                  ) : isBanned ? (
                    <span className="badge badge-error badge-sm">Banned</span>
                  ) : isPicked ? (
                    <span className="badge badge-warning badge-sm">
                      Picked (Pool of 4)
                    </span>
                  ) : isAvailable && canActNow ? (
                    <span className="badge badge-primary badge-outline badge-sm">
                      Click to {room.state.turnAction?.toUpperCase()}
                    </span>
                  ) : (
                    <span className="badge badge-ghost badge-sm">Available</span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Action Timeline */}
      {room.state.actions.length > 0 && (
        <div className="card card-border bg-base-100">
          <div className="card-body p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider opacity-60 mb-2">
              Veto Timeline
            </h3>
            <ol className="space-y-1.5 text-xs">
              {room.state.actions.map((a) => {
                const mapName =
                  room.map_pool.find((m) => m.slug === a.mapSlug)?.name ??
                  a.mapSlug;
                return (
                  <li
                    key={a.step}
                    className="flex items-center justify-between rounded bg-base-200 px-3 py-2"
                  >
                    <span>
                      <span className="mr-2 font-mono opacity-50">
                        #{a.step}
                      </span>
                      <span
                        className={
                          a.team === "A"
                            ? "font-bold text-info"
                            : a.team === "B"
                              ? "font-bold text-warning"
                              : "font-bold text-success"
                        }
                      >
                        {a.team === "SERVER"
                          ? "Server Random Draw"
                          : `Team ${a.team}${a.actorName ? ` (${a.actorName})` : ""}`}
                      </span>{" "}
                      <span className="opacity-70">
                        {a.type === "ban"
                          ? "banned"
                          : a.type === "pick"
                            ? "picked"
                            : "selected"}
                      </span>{" "}
                      <span className="font-bold">{mapName}</span>
                    </span>
                    <span className="font-mono text-[10px] opacity-50">
                      {new Date(a.timestamp).toLocaleTimeString()}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
