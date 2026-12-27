# campus-tunnel

A personal browser proxy for this network. The Scramjet frontend and its Wisp
proxy run on a GitHub Actions runner, so proxied requests leave from GitHub's
network instead of this connection. A Cloudflare quick tunnel gives the runner
a temporary HTTPS URL.

## Start a tunnel

From PowerShell in this folder:

```powershell
.\tools\start-tunnel.ps1
```

The script dispatches the `tunnel` workflow, waits for the URL, saves it to
`.tunnel-url`, and opens it in your browser. Then:

1. Wait a couple of seconds for Scramjet to set up its service worker.
2. Type the blocked site (for example `store.steampowered.com`) into the box
   and press Enter.
3. The site loads inside the Scramjet frame. Links stay proxied.

Start it by hand:

```powershell
gh workflow run tunnel.yml -R masalahakukemasalahkauha-creator/campus-tunnel --ref main
gh run list -R masalahakukemasalahkauha-creator/campus-tunnel --workflow tunnel.yml --limit 3
gh run download <run-id> -R masalahakukemasalahkauha-creator/campus-tunnel -n tunnel-url -D .
Get-Content .\tunnel-url.txt
```

Stop it early with `.\tools\stop-tunnel.ps1`, or
`gh run cancel <run-id> -R masalahakukemasalahkauha-creator/campus-tunnel`.

## How it works

```
browser -> https://<random>.trycloudflare.com -> cloudflared on GitHub Actions
        -> Scramjet + Wisp server on the runner -> the blocked site
```

- `server.js` runs Scramjet's bootstrap server (`@mercuryworkshop/proxy-bootstrap`)
  with its Wisp WebSocket endpoint at `/wisp/`.
- The workflow starts the server, runs `cloudflared tunnel --url ...` and publishes
  the generated URL as a short-lived `tunnel-url` artifact.
- The browser loads Scramjet. Its service worker rewrites pages, and their
  requests travel over WSS to the runner, which fetches them from Azure.

## Notes

- Each start gets a new random URL and runs for about 5h40m (the job sleeps
  20,500 s, under the 6h hosted-runner limit).
- The random URL is effectively the access key. Keep it to yourself.
- This repo is private, so Actions minutes come from the free quota (2,000
  min/month on GitHub Free). Start it on demand rather than 24/7.
- Wisp is restricted to TCP ports 80 and 443, no UDP, no direct IP, private or
  loopback destinations allowed, with stream caps and WARN-level logging.
- Sites that block datacenter IPs or require DRM may still not work.
- Built on [Scramjet](https://github.com/MercuryWorkshop/scramjet) (AGPL-3.0),
  Wisp, and the `create-proxy-app` starter template.
