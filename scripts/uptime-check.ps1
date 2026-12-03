# Sondeo de disponibilidad (RNF03): consulta /api/health cada N segundos y agrega timestamp,status a un CSV.
# Uso: powershell -File scripts/uptime-check.ps1 -Url http://localhost:8080/api/health -IntervalSeconds 60 -Csv uptime.csv
param(
  [string]$Url = 'http://localhost:8080/api/health',
  [int]$IntervalSeconds = 60,
  [string]$Csv = 'uptime.csv',
  [int]$MaxSamples = 0 # 0 = hasta Ctrl+C
)
if (-not (Test-Path $Csv)) { 'timestamp,status' | Out-File $Csv -Encoding utf8 }
$n = 0
while ($MaxSamples -eq 0 -or $n -lt $MaxSamples) {
  try { $status = (Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 10).StatusCode }
  catch { $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 } }
  "$((Get-Date).ToString('o')),$status" | Out-File $Csv -Append -Encoding utf8
  $n++
  if ($MaxSamples -eq 0 -or $n -lt $MaxSamples) { Start-Sleep -Seconds $IntervalSeconds }
}
