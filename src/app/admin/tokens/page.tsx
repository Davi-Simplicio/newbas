"use client";

import { useEffect, useState } from "react";
import { Check, Copy, LogOut } from "lucide-react";
import type { IngestToken, PlayerWithStats } from "@/types/db";

export default function AdminTokensPage() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tokens, setTokens] = useState<IngestToken[]>([]);
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [label, setLabel] = useState("");
  const [ownerPlayerId, setOwnerPlayerId] = useState("");
  const [newlyIssuedToken, setNewlyIssuedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState<"token" | "bat" | null>(null);
  const [creating, setCreating] = useState(false);

  async function loadAuthedData() {
    const [tRes, pRes] = await Promise.all([
      fetch("/api/admin/tokens"),
      fetch("/api/players"),
    ]);
    if (tRes.ok) {
      const tData = await tRes.json();
      setTokens(tData.tokens || []);
    }
    if (pRes.ok) {
      const pData = await pRes.json();
      setPlayers(pData.players || []);
    }
  }

  useEffect(() => {
    fetch("/api/auth/login")
      .then((r) => r.json())
      .then((d) => {
        setAuthenticated(Boolean(d.authenticated));
        if (d.authenticated) loadAuthedData();
      });
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      setAuthenticated(true);
      setPassword("");
      await loadAuthedData();
    } else {
      const d = await res.json();
      setLoginError(d.error || "Invalid password");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/login", { method: "DELETE" });
    setAuthenticated(false);
    setTokens([]);
    setNewlyIssuedToken(null);
  }

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim(),
          owner_player_id: ownerPlayerId || null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNewlyIssuedToken(data.rawToken);
        setTokens(data.tokens || []);
        setLabel("");
        setOwnerPlayerId("");
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    if (
      !confirm(
        "Revoke this ingest token? The host watcher using it will stop authenticating."
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/tokens/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadAuthedData();
    }
  }

  const appOrigin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";

  const batSnippet = newlyIssuedToken
    ? `@echo off
set INGEST_URL=${appOrigin}/api/ingest/cs2
set INGEST_TOKEN=${newlyIssuedToken}
set CS2_MODE=logs
set CS2_GAME_DIR=C:\\Program Files (x86)\\Steam\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo
node "%~dp0cs2-watcher.mjs"
pause`
    : "";

  function copy(text: string, which: "token" | "bat") {
    navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), 2000);
  }

  if (authenticated === null) {
    return <p className="text-sm opacity-60">Checking session...</p>;
  }

  if (!authenticated) {
    return (
      <div className="card card-border bg-base-100 mx-auto max-w-md">
        <div className="card-body gap-4 p-6">
          <div>
            <h1 className="card-title text-lg">Host / Admin Login</h1>
            <p className="text-xs opacity-70">
              Sign in to issue or revoke per-host CS2 log ingest tokens.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="password"
              required
              placeholder="Admin password (default: gghub)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input input-bordered w-full"
            />
            {loginError && <p className="text-xs text-error">{loginError}</p>}
            <button type="submit" className="btn btn-primary btn-block">
              Unlock Token Manager
            </button>
          </form>

          <p className="text-[11px] opacity-60">
            Set <code className="font-mono">ADMIN_PASSWORD</code> in{" "}
            <code className="font-mono">.env.local</code> to change the local password.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Host Ingest Tokens</h1>
          <p className="text-xs opacity-70">
            Stored as SHA-256 hashes and verified with timing-safe comparison on{" "}
            <code className="font-mono">POST /api/ingest/cs2</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="btn btn-sm btn-outline"
        >
          <LogOut className="h-4 w-4 stroke-[1.75]" />
          Sign out
        </button>
      </div>

      {/* Create Token Form */}
      <form onSubmit={handleCreateToken} className="card card-border bg-base-100">
        <div className="card-body gap-3 p-4">
          <h2 className="card-title text-sm">Issue New Host Token</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Label (e.g. Host PC - Main)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="input input-sm input-bordered w-full"
            />
            <select
              value={ownerPlayerId}
              onChange={(e) => setOwnerPlayerId(e.target.value)}
              className="select select-sm select-bordered w-full"
            >
              <option value="">Owner (Optional)</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nickname}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={creating}
              className="btn btn-sm btn-primary w-full"
            >
              {creating ? "Generating..." : "Generate Token"}
            </button>
          </div>
        </div>
      </form>

      {/* Newly Issued Token */}
      {newlyIssuedToken && (
        <div className="card card-border border-success bg-base-100">
          <div className="card-body gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-success">
                  Token Issued — Copy It Now (Shown Once)
                </p>
                <p className="mt-1 font-mono text-xs">{newlyIssuedToken}</p>
              </div>
              <button
                type="button"
                onClick={() => copy(newlyIssuedToken, "token")}
                className="btn btn-success btn-xs"
              >
                {copied === "token" ? (
                  <Check className="h-3.5 w-3.5 stroke-[1.75]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 stroke-[1.75]" />
                )}
                {copied === "token" ? "Copied" : "Copy token"}
              </button>
            </div>

            <div className="rounded border border-base-300 bg-base-200 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold opacity-70">
                  scripts/start-cs2-watcher.bat
                </span>
                <button
                  type="button"
                  onClick={() => copy(batSnippet, "bat")}
                  className="btn btn-ghost btn-xs text-success"
                >
                  {copied === "bat" ? "Copied!" : "Copy .bat"}
                </button>
              </div>
              <pre className="overflow-x-auto font-mono text-[11px] text-success">
                {batSnippet}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Tokens Table */}
      <div className="card card-border bg-base-100 overflow-hidden">
        <table className="table table-sm table-zebra">
          <thead>
            <tr>
              <th>Label</th>
              <th>Owner</th>
              <th>Created</th>
              <th>Status</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {tokens.map((t) => (
              <tr key={t.id}>
                <td className="font-semibold">{t.label}</td>
                <td>{t.owner_nickname || <span className="opacity-40">—</span>}</td>
                <td className="text-xs opacity-70">
                  {new Date(t.created_at).toLocaleString()}
                </td>
                <td>
                  {t.revoked_at ? (
                    <span className="badge badge-error badge-sm">Revoked</span>
                  ) : (
                    <span className="badge badge-success badge-sm">Active</span>
                  )}
                </td>
                <td className="text-right">
                  {!t.revoked_at && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(t.id)}
                      className="btn btn-ghost btn-xs text-error"
                    >
                      Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {tokens.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center opacity-50">
                  No host ingest tokens issued yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
