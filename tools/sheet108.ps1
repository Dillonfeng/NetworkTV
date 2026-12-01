Add-Type -AssemblyName System.Drawing
$snap = Get-Content 'G:\Home PC\NetworkTV\data\snap108.json' -Raw | ConvertFrom-Json
$live = @($snap | Where-Object { $_.res -ne 'DEAD' })
$W=480; $H=270; $CW=480; $CH=298; $COLS=4; $ROWS=3; $PER=12
$n=[math]::Ceiling($live.Count/$PER)
for($i=0;$i -lt $n;$i++){
 $st=$i*$PER; $en=[math]::Min($st+$PER-1,$live.Count-1)
 $batch=@($live[$st..$en])
 $canvas=New-Object System.Drawing.Bitmap ($CW*$COLS),($CH*$ROWS)
 $g=[System.Drawing.Graphics]::FromImage($canvas); $g.Clear([System.Drawing.Color]::Black)
 $font=New-Object System.Drawing.Font('Arial',14,[System.Drawing.FontStyle]::Bold)
 for($j=0;$j -lt $batch.Count;$j++){
  $c=$j%$COLS; $r=[math]::Floor($j/$COLS); $x=$c*$CW; $y=$r*$CH
  try{ $img=[System.Drawing.Image]::FromFile($batch[$j].file); $g.DrawImage($img,$x,$y+26,$W,$H); $img.Dispose() } catch {}
  $g.DrawString(('{0}  {1}' -f $batch[$j].n,$batch[$j].res),$font,[System.Drawing.Brushes]::Yellow,$x+4,$y+4)
 }
 $g.Dispose(); $f='G:\Home PC\NetworkTV\data\shots\s108_{0}.jpg' -f $i
 $canvas.Save($f,[System.Drawing.Imaging.ImageFormat]::Jpeg); $canvas.Dispose(); Write-Output $f
}