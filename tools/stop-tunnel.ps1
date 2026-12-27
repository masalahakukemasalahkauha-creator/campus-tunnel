$repo = "masalahakukemasalahkauha-creator/campus-tunnel"
$runs = gh run list -R $repo --workflow tunnel.yml --limit 20 --json databaseId,status | ConvertFrom-Json
$active = $runs | Where-Object { $_.status -ne "completed" }
foreach ($run in $active) {
	gh run cancel $run.databaseId -R $repo
}
$urlFile = Join-Path $PSScriptRoot "..\.tunnel-url"
if (Test-Path $urlFile) { Remove-Item $urlFile -Force }
if ($active) { Write-Host "Cancelled $($active.Count) active tunnel run(s)." } else { Write-Host "No active tunnel runs." }
