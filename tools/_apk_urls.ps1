Add-Type -AssemblyName System.IO.Compression.FileSystem
$apk = "$env:TEMP\ntv_apk\bjhr.apk"
$zip = [System.IO.Compression.ZipFile]::OpenRead($apk)
$sb = New-Object System.Collections.ArrayList

foreach ($e in $zip.Entries) {
  $n = $e.FullName
  $isDex = $n -match '\.dex$'
  $isAsset = ($n -match '^assets/' -and $n -match '\.(js|json|xml|txt|html)$')
  if (-not ($isDex -or $isAsset)) { continue }
  if ($e.Length -gt 60MB) { continue }
  try {
    $s = New-Object System.IO.StreamReader($e.Open(), [System.Text.Encoding]::GetEncoding(28591))
    $t = $s.ReadToEnd()
    $s.Close()
  } catch { continue }
  $ms = [regex]::Matches($t, 'https?://[a-zA-Z0-9\.\-]{4,60}')
  foreach ($m in $ms) { [void]$sb.Add($m.Value) }
  $ms2 = [regex]::Matches($t, '[a-zA-Z0-9\-\.]{2,40}\.(?:m3u8|flv)')
  foreach ($m in $ms2) { [void]$sb.Add("STREAM:" + $m.Value) }
}
$zip.Dispose()

Write-Output ("总命中: " + $sb.Count)
$hosts = $sb | Where-Object { $_ -notlike 'STREAM:*' } | ForEach-Object { ([uri]$_).Host } | Group-Object | Sort-Object Count -Descending
Write-Output "=== 域名 Top40 ==="
$hosts | Select-Object -First 40 | ForEach-Object { "{0,6}  {1}" -f $_.Count, $_.Name }
Write-Output "=== 流地址 ==="
$sb | Where-Object { $_ -like 'STREAM:*' } | Group-Object | Sort-Object Count -Descending | Select-Object -First 20 | ForEach-Object { "{0,4}  {1}" -f $_.Count, $_.Name }
Write-Output "=== 含 live/tv/stream 的完整 URL ==="
$sb | Where-Object { $_ -notlike 'STREAM:*' -and $_ -match '(live|/tv|stream|channel|hls|play)' } | Group-Object | Sort-Object Count -Descending | Select-Object -First 30 | ForEach-Object { "{0,4}  {1}" -f $_.Count, $_.Name }
