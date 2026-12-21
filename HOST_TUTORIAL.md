# CS2 Match Host Tutorial & Automatic Log Sync

Use this guide on whoever's PC is hosting game night. Enable logging **before** the match goes live—CS2 does not retroactively save unlogged client-hosted matches.

**CS2 folder path** *(note `game\csgo`, not the old CS:GO `\csgo`)*:
- **Windows:** `C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\`
- **Linux:** `~/.local/share/Steam/steamapps/common/Counter-Strike Global Offensive/game/csgo/`

---

## 1. One-Time Host Setup

### Networking
- **Radmin VPN (easiest):** Everyone joins the same private network. Friends join with `connect YOUR_RADMIN_IP:27015`.
- **Port forwarding:** Forward **UDP 27015** on your router to your PC and allow CS2 through Windows Firewall.

### Create `mix.cfg` (Avoid CS2 Console Paste Limit)
CS2's console truncates long pasted strings. Save [`scripts/mix.cfg`](scripts/mix.cfg) into `game\csgo\cfg\mix.cfg` (make sure it is not named `mix.cfg.txt`), then activate everything with `exec mix`:

```cfg
// --- Logs Automaticos da Partida (sem sv_cheats) ---
log on
sv_logfile 1
sv_log_onefile 1
mp_logdetail 3
mp_logdetail_items 1
mp_logmoney 1

// --- Rede e Desempenho do Host ---
rate 786432
sv_maxrate 300000
engine_no_focus_sleep 0
fps_max 144

// --- Regras de Times e Partida ---
bot_kick
mp_limitteams 0
mp_autoteambalance 0
mp_overtime_enable 1
mp_round_restart_delay 12
mp_freezetime 10
mp_halftime_duration 30
mp_team_timeout_max 3
mp_team_timeout_time 60

// --- Protecao contra Kicks e Bans ---
mp_autokick 0
mp_td_dmgtokick 0
mp_tkpunish 0
sv_vote_issue_kick_allowed 0

// --- Comunicacao (Alltalk com aviso no chat) ---
sv_auto_full_alltalk_during_warmup_half_end 1
alias "alltalk_on" "sv_full_alltalk 1; say ALLTALK: ATIVADO; bind p alltalk_off"
alias "alltalk_off" "sv_full_alltalk 0; say ALLTALK: DESATIVADO; bind p alltalk_on"
bind "p" "alltalk_on"

echo "mix.cfg loaded - logging & mix rules active"
```

### Add Steam Launch Options (Log Fallback)
Steam Library -> Right-click **Counter-Strike 2** -> **Properties** -> **General** -> **Launch Options**:

```text
-condebug -conclearlog
```

---

## 2. Automatic Log Watcher Script

Copy [`scripts/cs2-watcher.mjs`](scripts/cs2-watcher.mjs) and [`scripts/start-cs2-watcher.bat`](scripts/start-cs2-watcher.bat) into a folder like `C:\cs2-sync\`.

1. Open `/admin/tokens` on the website, sign in (default local password: `gghub`), and generate a host token.
2. Paste your token into `start-cs2-watcher.bat`:
   ```bat
   @echo off
   set INGEST_URL=http://localhost:3000/api/ingest/cs2
   set INGEST_TOKEN=paste-your-personal-token-here
   set CS2_MODE=logs
   set CS2_GAME_DIR=C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo
   node "%~dp0cs2-watcher.mjs"
   pause
   ```
   *(If `game\csgo\logs\` stays empty on your PC, change `CS2_MODE=console`.)*

---

## 3. Useful Host Console Commands

### Match Control
| Command | Purpose |
| :--- | :--- |
| `exec mix` | Load logging & lobby rules |
| `changelevel de_mirage` | Switch map (`de_inferno`, `de_ancient`, `de_anubis`, `de_cache`, `de_dust2`, `de_nuke`) |
| `mp_warmup_end` | End warmup immediately |
| `mp_restartgame 1` | Restart match cleanly (records `Match_Start`) |
| `mp_pause_match` / `mp_unpause_match` | Pause / resume at freeze time |
| `mp_swapteams` | Swap CT and T sides |
| `bot_kick` | Remove all bots |

### Logging CVars (No `sv_cheats` required)
| Command | Purpose |
| :--- | :--- |
| `log on` / `log off` | Start / stop server logging |
| `sv_logfile 1` | Write logs to `game\csgo\logs\` |
| `sv_log_onefile 1` | Keep all output in one file |
| `mp_logdetail 3` | Log damage + buyzone events |
| `mp_logdetail_items 1` | Log pickups and drops |
| `mp_logmoney 1` | Log economy changes |

### Voice, Demos & Direct HTTP Push
| Command | Purpose |
| :--- | :--- |
| `cl_mute_enemy_team 0` | Run by each player to hear enemy voice during warmup/halftime/end |
| `sv_full_alltalk 1` | Enable global voice during live rounds (`0` to turn off) |
| `tv_enable 1` | Enable CSTV demo recording (run **before** `changelevel`) |
| `tv_record match_name` / `tv_stoprecord` | Record / save `.dem` replay |
| `logaddress_add_http "http://HOST:3000/api/ingest/cs2/TOKEN"` | Push logs over HTTP without the watcher script |

---

## 4. Game-Night Checklist

1. Split teams on `/` and complete the Map Veto on `/veto`.
2. Double-click `start-cs2-watcher.bat` and leave the window open.
3. In CS2, go to **Play → Practice → Competitive** (Training/Practice mode) and launch any map.
4. Open console (`~`), run `exec mix`, then `changelevel <map>` (e.g. `changelevel de_mirage`).
5. Have friends run `connect YOUR_IP:27015`, join their teams, then run `mp_restartgame 1`.
6. After `Game Over:`, open `/matches`, link any unmatched SteamID64 once, and click **Confirm & Apply Ratings** to award Rank Points.
7. Run `log off` in CS2 console and close the watcher window.
