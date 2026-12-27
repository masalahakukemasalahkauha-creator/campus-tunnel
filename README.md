# Campus Tunnel

An access-code-gated VLESS relay, running on GitHub Actions, with a small Windows client and a code-entry page for phones.

## How access works

1. A student runs the Campus Tunnel installer and enters their personal access code once.
2. The client reads the public `docs/live.json` pointer to find the current gateway.
3. It sends `POST /api/config` with the code. The gateway hashes the code and looks it up in the
   `STUDENT_KEYS` Actions secret.
4. On success it returns **only that student's** VLESS UUID plus the current relay host/path.
5. The client writes an Xray config and opens a dedicated Chrome/Edge window with a local proxy.
   Every 60 seconds it asks the gateway again, so rotation and revocation are picked up.

`STUDENT_KEYS` is never in the repo or installer. It is a JSON array of
`{ "name": "student-01", "code": "…", "uuid": "…" }` entries in repository Actions secrets.
The admin copy lives outside the repo in `CampusTunnel-Admin/keys.json` (do not commit it).

The gateway rejects wrong codes (401) and rate-limits repeated failures per client (429). The
public repo contains the gateway source and workflow — that is fine; no credentials are there.

## Revoke / rotate

- Remove or replace an entry in `CampusTunnel-Admin/keys.json`, then:
  ```powershell
  Get-Content .\CampusTunnel-Admin\keys.json -Raw | gh secret set STUDENT_KEYS -R masalahakukemasalahkauha-creator/campus-tunnel
  gh workflow run tunnel.yml -R masalahakukemasalahkauha-creator/campus-tunnel --ref main -f force=true
  ```
- To rotate everything, generate a new `STUDENT_KEYS`, update the secret, force a new run and give
  students the new codes. Cancel old runs so they stop serving old identities quickly.
- Pausing the whole service: `gh variable set TUNNEL_PAUSED -R <repo> -b true` and cancel runs
  (the `tools/stop-tunnel.ps1` helper does this). Resume with `tools/start-tunnel.ps1`.

## Public surface

After the auth fix the public repo contains:

- `docs/live.json` — only the current gateway URL and rotation timestamp (no credentials)
- `docs/index.html` — a page where a student enters a code and receives their own VLESS link
- workflow source, gateway source, and server logs/artifacts (no codes; secret values are masked)

Removed from public docs: `relay.json` (host/UUID/path), `sub.txt`, `vless.txt`, `qr.svg`.
Old rotations in git history only contain identifiers that are already dead.

## Notes

- The gateway replaces the earlier Scramjet web portal. `/` is 404; the only API is
  `/healthz` and the code-gated `/api/config`.
- Each access code has its own Xray UUID. Revoking a code removes that UUID on the next run;
  other students keep working.
- Rotation and health watchdog behaviour is unchanged: a run hands over at ~4h15m, and an
  in-job watchdog hands over early after two failed health checks.
- The old `CampusTunnel-Mobile/sub.txt` subscription is gone; phones use the access page at
  `https://masalahakukemasalahkauha-creator.github.io/campus-tunnel/` with their code.
- Built on Xray-core (MPL-2.0) and Cloudflare quick tunnels; GitHub Actions fair-use applies.
