"use client";

import { useEffect, useState } from "react";
import {
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Copy,
  Check,
  Terminal,
} from "lucide-react";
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
    if (!confirm("Revoke this ingest token? The host watcher using it will stop authenticating.")) {
      return;
    }
    const res = await fetch(`/api/admin/tokens/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadAuthedData();
    }
  }

  const appOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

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
    return <p className="text-sm text-slate-500">Checking session...</p>;
  }

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-800 bg-[#121722] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 ring-1 ring-amber-500/30">
            <Lock className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Host / Admin Login</h1>
            <p className="text-xs text-slate-400">
              Sign in to issue or revoke per-host CS2 log ingest tokens.
            </p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="password"
            required
            placeholder="Admin password (default: gghub)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
          {loginError && (
            <p className="text-xs text-rose-400">{loginError}</p>
          )}
          <button
            type="submit"
            className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            Unlock Token Manager
          </button>
        </form>
        <p className="text-[11px] text-slate-500">
          Set <code className="text-slate-300">ADMIN_PASSWORD</code> in{" "}
          <code className="text-slate-300">.env.local</code> to change the local password.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-6 w-6 text-amber-400" />
          <div>
            <h1 className="text-xl font-bold text-white">Host Ingest Tokens</h1>
            <p className="text-xs text-slate-400">
              Tokens are stored as SHA-256 hashes and verified with timing-safe comparison on{" "}
              <code className="text-slate-300">POST /api/ingest/cs2</code>.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      {/* Create Token Form */}
      <form
        onSubmit={handleCreateToken}
        className="rounded-xl border border-slate-800 bg-[#121722] p-4"
      >
        <h2 className="mb-3 text-sm font-semibold text-white">
          Issue New Host Token
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Label (e.g. Host PC - Main)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
          <select
            value={ownerPlayerId}
            onChange={(e) => setOwnerPlayerId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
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
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {creating ? "Generating..." : "Generate Token"}
          </button>
        </div>
      </form>

      {/* Newly Issued Token (Shown Once) */}
      {newlyIssuedToken && (
        <div className="rounded-xl border border-emerald-500/50 bg-emerald-500/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-emerald-300">
                Token Issued — Copy It Now (Shown Once)
              </p>
              <p className="font-mono text-xs text-white mt-1">
                {newlyIssuedToken}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copy(newlyIssuedToken, "token")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              {copied === "token" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied === "token" ? "Copied Token" : "Copy Token"}
            </button>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0b0e14] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                <Terminal className="h-3.5 w-3.5" />
                Ready-to-use scripts/start-cs2-watcher.bat
              </span>
              <button
                type="button"
                onClick={() => copy(batSnippet, "bat")}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                {copied === "bat" ? "Copied!" : "Copy .bat"}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] text-emerald-300">
              {batSnippet}
            </pre>
          </div>
        </div>
      )}

      {/* Tokens Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#121722]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-900/60 text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3">Label</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {tokens.map((t) => (
              <tr key={t.id} className="hover:bg-slate-800/35">
                <td className="px-4 py-3 font-medium text-white">{t.label}</td>
                <td className="px-4 py-3 text-slate-300">
                  {t.owner_nickname || <span className="text-slate-600">—</span>}
                </td>
                <td className="px-4 py-3 text-xs text-slate-400">
                  {new Date(t.created_at).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  {t.revoked_at ? (
                    <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-300">
                      Revoked
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                      Active
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  {!t.revoked_at && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(t.id)}
                      className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {tokens.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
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
