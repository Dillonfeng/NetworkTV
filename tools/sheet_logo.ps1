Add-Type -AssemblyName System.Drawing
$files = Get-ChildItem "$env:TEMP\ntvlogo\L*.jpg" | Sort-Object Name
$CW=640; $CH=400; $COLS=2; $ROWS=[math]::Ceiling($files.Count/$COLS)
$canvas=New-Object System.Drawing.Bitmap ($CW*$COLS),($CH*$ROWS)
$g=[System.Drawing.Graphics]::FromImage($canvas); $g.Clear([System.Drawing.Color]::Black)
$font=New-Object System.Drawing.Font('Arial',18,[System.Drawing.FontStyle]::Bold)
for($i=0;$i -lt $files.Count;$i++){
 $c=$i%$COLS; $r=[math]::Floor($i/$COLS); $x=$c*$CW; $y=$r*$CH
 $img=[System.Drawing.Image]::FromFile($files[$i].FullName); $g.DrawImage($img,$x,$y+34,$CW,360); $img.Dispose()
 $g.DrawString($files[$i].BaseName,$font,[System.Drawing.Brushes]::Yellow,$x+6,$y+4)
}
$g.Dispose(); $f="$env:TEMP\ntvlogo\logos.jpg"; $canvas.Save($f,[System.Drawing.Imaging.ImageFormat]::Jpeg); $canvas.Dispose(); Write-Output $f