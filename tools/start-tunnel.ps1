param([switch]$NoOpen)

$ErrorActionPreference = "Stop"
$repo = "masalahakukemasalahkauha-creator/campus-tunnel"
$before = [datetimeoffset]::UtcNow.AddSeconds(-5)

gh variable set TUNNEL_PAUSED -R $repo -b false | Out-Null
gh workflow run tunnel.yml -R $repo --ref main -f force=true | Out-Host

$run = $null
for ($i = 0; $i -lt 30 -and -not $run; $i++) {
	Start-Sleep -Seconds 2
	$runs = gh run list -R $repo --workflow tunnel.yml --limit 5 --json databaseId,createdAt | ConvertFrom-Json
	$run = $runs | Where-Object { [datetimeoffset]::Parse($_.createdAt) -ge $before } | Select-Object -First 1
}
if (-not $run) { throw "Could not find the new workflow run." }
Write-Host "Run $($run.databaseId) started. Waiting for the tunnel URL..."

$tmp = Join-Path $env:TEMP "campus-tunnel-$($run.databaseId)"
$url = $null
for ($i = 0; $i -lt 80 -and -not $url; $i++) {
	Start-Sleep -Seconds 3
	try {
		gh run download $run.databaseId -R $repo -n tunnel-url -D $tmp 2>$null | Out-Null
		$file = Join-Path $tmp "tunnel-url.txt"
		if (Test-Path $file) {
			$candidate = (Get-Content $file -Raw).Trim()
			if ($candidate -match "^https://[a-z0-9-]+\.trycloudflare\.com$") { $url = $candidate }
		}
	} catch {}
	if (-not $url) {
		$state = gh run view $run.databaseId -R $repo --json status,conclusion | ConvertFrom-Json
		if ($state.status -eq "completed") {
			throw "Run finished without a URL ($($state.conclusion)). View logs: gh run view $($run.databaseId) -R $repo --log"
		}
	}
}
if (-not $url) { throw "Timed out waiting for the tunnel URL." }

Set-Content -Path (Join-Path $PSScriptRoot "..\.tunnel-url") -Value $url
Write-Host ""
Write-Host "Tunnel is up: $url"
Write-Host "Stable portal: https://masalahakukemasalahkauha-creator.github.io/campus-tunnel/"
Write-Host "The scheduled workflow now renews the tunnel automatically while TUNNEL_PAUSED is false."
Write-Host "Pause everything with tools\stop-tunnel.ps1."
if (-not $NoOpen) { Start-Process $url }
