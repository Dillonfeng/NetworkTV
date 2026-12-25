Add-Type -AssemblyName System.IO.Compression.FileSystem
$apk = Join-Path $env:TEMP 'ntv_tj\jinyun.apk'
$out = Join-Path $env:TEMP 'ntv_tj\out'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$zip = [System.IO.Compression.ZipFile]::OpenRead($apk)
Write-Output ("条目 " + $zip.Entries.Count)
$n = 0
foreach ($e in $zip.Entries) {
  $name = $e.FullName
  $take = ($name -match '\.dex$') -or ($name -match '^assets/' -and $e.Length -lt 30MB) -or ($name -match '^res/raw/' -and $e.Length -lt 5MB)
  if (-not $take) { continue }
  if ($e.Length -gt 90MB) { continue }
  $target = Join-Path $out ($name -replace '/', '_')
  try { [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $target, $true); $n++ } catch { }
}
$zip.Dispose()
Write-Output ("抽取 " + $n)
Get-ChildItem $out | Sort-Object Length -Descending | Select-Object -First 10 | ForEach-Object { "{0,12:N0}  {1}" -f $_.Length, $_.Name }
