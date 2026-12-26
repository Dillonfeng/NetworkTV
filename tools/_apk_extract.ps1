param([string]$Apk, [string]$Out, [switch]$WithSo)
Add-Type -AssemblyName System.IO.Compression.FileSystem
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$zip = [System.IO.Compression.ZipFile]::OpenRead($Apk)
$n = 0
foreach ($e in $zip.Entries) {
  $name = $e.FullName
  $take = $false
  if ($name -match '\.dex$') { $take = $true }
  elseif ($name -match '^assets/' -and $e.Length -lt 30MB) { $take = $true }
  elseif ($name -match '^res/raw/' -and $e.Length -lt 5MB) { $take = $true }
  elseif ($WithSo -and $name -match '^lib/arm64-v8a/.*\.so$' -and $e.Length -lt 200MB) { $take = $true }
  if (-not $take) { continue }
  $target = Join-Path $Out ($name -replace '/', '_')
  try { [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $target, $true); $n++ } catch { }
}
$zip.Dispose()
Write-Output ("抽取 " + $n)
Get-ChildItem $Out | Sort-Object Length -Descending | Select-Object -First 8 | ForEach-Object { "{0,12:N0}  {1}" -f $_.Length, $_.Name }
