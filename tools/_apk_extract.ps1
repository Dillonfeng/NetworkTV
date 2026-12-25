Add-Type -AssemblyName System.IO.Compression.FileSystem
$apk = "$env:TEMP\ntv_apk\bjhr.apk"
$out = "$env:TEMP\ntv_apk\out"
New-Item -ItemType Directory -Force -Path $out | Out-Null
$zip = [System.IO.Compression.ZipFile]::OpenRead($apk)
$n = 0
foreach ($e in $zip.Entries) {
  $name = $e.FullName
  $take = $false
  if ($name -match '\.dex$') { $take = $true }
  elseif ($name -match '^assets/' -and $e.Length -lt 20MB) { $take = $true }
  elseif ($name -match '^res/raw/' -and $e.Length -lt 5MB) { $take = $true }
  if (-not $take) { continue }
  if ($e.Length -gt 80MB) { continue }
  $target = Join-Path $out ($name -replace '/', '_')
  try {
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $target, $true)
    $n++
  } catch { }
}
$zip.Dispose()
Write-Output ("已抽取: " + $n)
Get-ChildItem $out | Sort-Object Length -Descending | Select-Object -First 12 | ForEach-Object { "{0,12:N0}  {1}" -f $_.Length, $_.Name }
