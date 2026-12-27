# Campus Tunnel

A self-renewing browser proxy for students on this network, built on Scramjet + Wisp and hosted on GitHub Actions.

**Student portal (stable link):**
<https://masalahakukemasalahkauha-creator.github.io/campus-tunnel/>

Open the portal, type a blocked site (for example `krillion.io`), and press **Open site**. Scramjet loads the page inside the portal tab and keeps its links proxied. No install or browser extension is needed.

You can also share a direct link to a site:
`https://masalahakukemasalahkauha-creator.github.io/campus-tunnel/?goto=https%3A%2F%2Fkrillion.io`

## How it stays alive

```
student -> GitHub Pages portal (stable)
        -> docs/live.json (current tunnel address)
        -> https://<random>.trycloudflare.com  [Cloudflare quick tunnel]
        -> GitHub Actions runner: Scramjet + Wisp -> blocked site
```

- The `tunnel` workflow has a cheap **check job every 30 minutes** (plus manual dispatch).
  It reads `docs/live.json`, calls the tunnel's `/healthz`, and skips if the tunnel is
  healthy and under 3 h 50 m old.
- Otherwise it starts a fresh runner, Scramjet server and cloudflared tunnel, then commits
  the new URL to `docs/live.json`. GitHub Pages serves the portal from `docs/`.
- The portal reads `docs/live.json` from both GitHub Pages and GitHub raw and uses whichever
  copy is newest, so a slow Pages rebuild does not leave students on an old address.
- Each tunnel job sleeps 20,500 s (~5 h 42 m, inside the 6 h hosted-runner limit).
  A new tunnel is started after ~4 h, so the old one is still up for ~1 h 40 m while
  students move to the new address.
- If a tunnel dies early, the health check notices and the next scheduled run replaces it
  (usually within 30 minutes).

There is no single permanent `trycloudflare.com` hostname: those are per-process random
hostnames. The **GitHub Pages URL is the stable address** and always points at the current one.

## Control

From PowerShell in this folder:

```powershell
.\tools\start-tunnel.ps1    # resume + force a fresh tunnel now, wait for URL, open it
.\tools\stop-tunnel.ps1     # pause: sets TUNNEL_PAUSED=true and cancels active runs
```

Equivalents with the GitHub CLI:

```powershell
gh variable set TUNNEL_PAUSED -R masalahakukemasalahkauha-creator/campus-tunnel -b false
gh workflow run tunnel.yml -R masalahakukemasalahkauha-creator/campus-tunnel --ref main -f force=true
gh variable set TUNNEL_PAUSED -R masalahakukemasalahkauha-creator/campus-tunnel -b true
gh run list -R masalahakukemasalahkauha-creator/campus-tunnel --workflow tunnel.yml --limit 10
```

- A manual `workflow_dispatch` without `force=true` behaves like a scheduled check:
  it only starts a tunnel if the current one is unhealthy or old.
- `TUNNEL_PAUSED=true` only blocks scheduled starts; a manual `force=true` dispatch still starts one.
- The workflow artifacts `tunnel-url` (current URL) and `tunnel-logs` (`server.log`,
  `cloudflared.log`) are kept per run for diagnosis.

## Notes and limits

- The repo is **public** so standard GitHub-hosted Actions minutes and GitHub Pages are free.
  It contains no secrets. Run logs and `docs/live.json` are public — do not put student data
  or private URLs in issues/logs.
- The Scramjet/Wisp endpoint is on a random `trycloudflare.com` hostname. Wisp is restricted
  to TCP ports 80 and 443, UDP off, no direct-IP, private or loopback destinations, a total
  stream cap, and WARN-level logging.
- This is best-effort, not an SLA: GitHub may delay scheduled runs or change free quotas.
  Sites that block datacenter IPs or need Widevine DRM may not work.
- Please use it respectfully — it is one shared egress and GitHub's fair-use expectations apply.

Built on [Scramjet](https://github.com/MercuryWorkshop/scramjet) (AGPL-3.0), Wisp, and the
`create-proxy-app` starter template. `server.js` pins proxy-bootstrap 0.0.5 to the stable
Scramjet 2.1.0 line and avoids a wisp-js 0.4.1 per-host-limit crash.
