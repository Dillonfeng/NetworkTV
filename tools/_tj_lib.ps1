Add-Type -AssemblyName System.IO.Compression.FileSystem
$apk = Join-Path $env:TEMP 'ntv_tj\jinyun.apk'
$out = Join-Path $env:TEMP 'ntv_tj\lib'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$zip = [System.IO.Compression.ZipFile]::OpenRead($apk)
$n = 0
foreach ($e in $zip.Entries) {
  if ($e.FullName -notmatch '^lib/arm64-v8a/.*\.so$') { continue }
  if ($e.Length -gt 200MB) { continue }
  $target = Join-Path $out ([System.IO.Path]::GetFileName($e.FullName))
  try { [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $target, $true); $n++; Write-Output ("  " + $e.Length + "  " + $e.FullName) } catch { }
}
$zip.Dispose()
Write-Output ("抽取 so: " + $n)
