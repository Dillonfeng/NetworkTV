Add-Type -AssemblyName System.Drawing
$snap = Get-Content 'G:\Home PC\NetworkTV\data\snap_20261129.json' -Raw | ConvertFrom-Json
$live = @($snap | Where-Object { $_.res -ne 'DEAD' })
$out = 'G:\Home PC\NetworkTV\data\shots'
$W = 384; $H = 216; $CW = 384; $CH = 240; $COLS = 4; $ROWS = 3; $PER = $COLS*$ROWS
$n = [math]::Ceiling($live.Count / $PER)
for ($i = 0; $i -lt $n; $i++) {
  $batch = $live[($i*$PER)..([math]::Min(($i+1)*$PER-1, $live.Count-1))]
  $canvas = New-Object System.Drawing.Bitmap ($CW*$COLS), ($CH*$ROWS)
  $g = [System.Drawing.Graphics]::FromImage($canvas)
  $g.Clear([System.Drawing.Color]::Black)
  $font = New-Object System.Drawing.Font('Arial',13,[System.Drawing.FontStyle]::Bold)
  $br = [System.Drawing.Brushes]::Yellow
  for ($j = 0; $j -lt $batch.Count; $j++) {
    $it = $batch[$j]
    $c = $j % $COLS; $r = [math]::Floor($j / $COLS)
    $x = $c*$CW; $y = $r*$CH
    try { $img = [System.Drawing.Image]::FromFile($it.file); $g.DrawImage($img, $x, $y+24, $W, $H); $img.Dispose() } catch {}
    $label = ('{0}_{1}  {2}' -f $it.k, $it.n, $it.res)
    $g.DrawString($label, $font, $br, $x+4, $y+3)
  }
  $g.Dispose()
  $f = Join-Path $out ('scan_{0}.jpg' -f $i)
  $canvas.Save($f, [System.Drawing.Imaging.ImageFormat]::Jpeg)
  $canvas.Dispose()
  Write-Output $f
}