$enc = [System.Text.Encoding]::GetEncoding('GBK')
$dir = "d:\Trae Work\NetworkTV\tools"
$files = Get-ChildItem $dir -Filter '_tj_*.html'
foreach ($f in $files) {
  $t = [System.IO.File]::ReadAllText($f.FullName, $enc)
  Write-Output ("===== " + $f.Name + " (" + $t.Length + ") =====")
  # 1) 流地址
  $ms = [regex]::Matches($t, 'https?://[^"''\s<>]{6,160}\.(?:m3u8|flv|mp4)[^"''\s<>]{0,60}')
  if ($ms.Count -gt 0) { $ms | Select-Object -First 6 | ForEach-Object { "  STREAM: " + $_.Value } }
  # 2) ckplayer / videoObject 配置
  $ms2 = [regex]::Matches($t, '(?s)videoObject\s*=\s*\{.{0,700}?\}')
  if ($ms2.Count -gt 0) { $ms2 | Select-Object -First 2 | ForEach-Object { "  VIDEOOBJ: " + ($_.Value -replace '\s+', ' ') } }
  # 3) live 关键字上下文
  $ms3 = [regex]::Matches($t, '(?i).{60}(?:live|zhibo|player_url|videourl|video_url).{140}')
  if ($ms3.Count -gt 0) { $ms3 | Select-Object -First 4 | ForEach-Object { "  CTX: " + ($_.Value -replace '\s+', ' ') } }
  # 4) swf
  $ms4 = [regex]::Matches($t, '[^"''\s<>]{4,120}\.swf[^"''\s<>]{0,80}')
  if ($ms4.Count -gt 0) { $ms4 | Select-Object -First 3 | ForEach-Object { "  SWF: " + $_.Value } }
}
