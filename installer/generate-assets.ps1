$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outDir = Split-Path -Parent $MyInvocation.MyCommand.Path

function New-Color([string]$hex, [int]$alpha = 255) {
  $h = $hex.TrimStart('#')
  return [System.Drawing.Color]::FromArgb(
    $alpha,
    [Convert]::ToInt32($h.Substring(0, 2), 16),
    [Convert]::ToInt32($h.Substring(2, 2), 16),
    [Convert]::ToInt32($h.Substring(4, 2), 16)
  )
}

function Save-Bmp24([System.Drawing.Bitmap]$src, [string]$path) {
  $dst = New-Object System.Drawing.Bitmap($src.Width, $src.Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($dst)
  try {
    $g.DrawImageUnscaled($src, 0, 0)
    $dst.Save($path, [System.Drawing.Imaging.ImageFormat]::Bmp)
  } finally {
    $g.Dispose()
    $dst.Dispose()
  }
}

function New-RoundedRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

# --- Main side panel image (328x628, crisp 2x for modern DPI) ---
$w = 328
$h = 628
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
try {
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

  # Background vertical gradient (#101010 -> #181818)
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(0, 0)),
    (New-Object System.Drawing.Point(0, $h)),
    (New-Color '#0c0c0c'),
    (New-Color '#161616')
  )
  $g.FillRectangle($bgBrush, 0, 0, $w, $h)
  $bgBrush.Dispose()

  # Subtle green glow behind the emblem
  $glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $glowPath.AddEllipse(-60, 80, 448, 360)
  $glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath)
  $glowBrush.CenterColor = New-Color '#1db954' 42
  $glowBrush.SurroundColors = @((New-Color '#121212' 0))
  $g.FillPath($glowBrush, $glowPath)
  $glowBrush.Dispose()
  $glowPath.Dispose()

  # Thin right accent border
  $borderPen = New-Object System.Drawing.Pen((New-Color '#2a2a2a'), 1)
  $g.DrawLine($borderPen, $w - 1, 0, $w - 1, $h)
  $borderPen.Dispose()

  # Klang emblem badge (rounded square)
  $badgePath = New-RoundedRect 104 176 120 120 28
  $badgeBrush = New-Object System.Drawing.SolidBrush((New-Color '#1db954'))
  $g.FillPath($badgeBrush, $badgePath)
  $badgeBrush.Dispose()
  $badgePath.Dispose()

  # Equalizer / soundwave bars inside badge
  $barBrush = New-Object System.Drawing.SolidBrush((New-Color '#0b0b0b'))
  $bars = @(
    @{ x = 132; h = 34 },
    @{ x = 148; h = 58 },
    @{ x = 164; h = 72 },
    @{ x = 180; h = 48 },
    @{ x = 196; h = 28 }
  )
  foreach ($b in $bars) {
    $bx = $b.x - 5
    $by = 236 - ($b.h / 2)
    $bp = New-RoundedRect $bx $by 10 $b.h 5
    $g.FillPath($barBrush, $bp)
    $bp.Dispose()
  }
  $barBrush.Dispose()

  # Brand title & subtle subtitle
  $titleFont = New-Object System.Drawing.Font('Segoe UI', 28, [System.Drawing.FontStyle]::Bold)
  $subFont = New-Object System.Drawing.Font('Segoe UI', 10.5, [System.Drawing.FontStyle]::Regular)
  $footFont = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Regular)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center

  $whiteBrush = New-Object System.Drawing.SolidBrush((New-Color '#ffffff'))
  $mutedBrush = New-Object System.Drawing.SolidBrush((New-Color '#b3b3b3'))
  $dimBrush = New-Object System.Drawing.SolidBrush((New-Color '#737373'))
  $greenBrush = New-Object System.Drawing.SolidBrush((New-Color '#1db954'))

  $g.DrawString('Klang', $titleFont, $whiteBrush, (New-Object System.Drawing.RectangleF(0, 322, $w, 54)), $sf)
  $g.DrawString('Desktop Music & Ambience', $subFont, $mutedBrush, (New-Object System.Drawing.RectangleF(0, 378, $w, 26)), $sf)
  $g.DrawString('formerly Soundroom', $footFont, $dimBrush, (New-Object System.Drawing.RectangleF(0, 404, $w, 22)), $sf)

  # Subtle equalizer decorative strip near bottom
  $decoHeights = @(8, 14, 22, 16, 28, 36, 24, 18, 30, 42, 26, 14, 20, 10, 16, 8)
  $startX = 48
  for ($i = 0; $i -lt $decoHeights.Count; $i++) {
    $dh = $decoHeights[$i]
    $dx = $startX + ($i * 15)
    $dy = 532 - ($dh / 2)
    $alpha = 60 + ($i % 3) * 30
    $db = New-Object System.Drawing.SolidBrush((New-Color '#1db954' $alpha))
    $dp = New-RoundedRect $dx $dy 5 $dh 2.5
    $g.FillPath($db, $dp)
    $dp.Dispose()
    $db.Dispose()
  }

  # Footer caption
  $g.DrawString('Windows Installer  •  Dark Theme', $footFont, $dimBrush, (New-Object System.Drawing.RectangleF(0, 578, $w, 24)), $sf)

  $titleFont.Dispose(); $subFont.Dispose(); $footFont.Dispose(); $sf.Dispose()
  $whiteBrush.Dispose(); $mutedBrush.Dispose(); $dimBrush.Dispose(); $greenBrush.Dispose()

  Save-Bmp24 $bmp (Join-Path $outDir 'wizard-image.bmp')
} finally {
  $g.Dispose()
  $bmp.Dispose()
}

# --- Small header icon image (110x116) ---
$sw = 110
$sh = 116
$sbmp = New-Object System.Drawing.Bitmap($sw, $sh)
$sg = [System.Drawing.Graphics]::FromImage($sbmp)
try {
  $sg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $sg.Clear((New-Color '#121212'))

  $bp = New-RoundedRect 17 20 76 76 18
  $bb = New-Object System.Drawing.SolidBrush((New-Color '#1db954'))
  $sg.FillPath($bb, $bp)
  $bb.Dispose()
  $bp.Dispose()

  $barB = New-Object System.Drawing.SolidBrush((New-Color '#0b0b0b'))
  $sbars = @(
    @{ x = 35; h = 22 },
    @{ x = 45; h = 38 },
    @{ x = 55; h = 46 },
    @{ x = 65; h = 31 },
    @{ x = 75; h = 18 }
  )
  foreach ($b in $sbars) {
    $bx = $b.x - 3.2
    $by = 58 - ($b.h / 2)
    $p = New-RoundedRect $bx $by 6.4 $b.h 3.2
    $sg.FillPath($barB, $p)
    $p.Dispose()
  }
  $barB.Dispose()

  Save-Bmp24 $sbmp (Join-Path $outDir 'wizard-small.bmp')
} finally {
  $sg.Dispose()
  $sbmp.Dispose()
}

Write-Host "Generated wizard-image.bmp and wizard-small.bmp in $outDir"

# --- Multi-size app/installer icon (klang.ico: 256, 64, 48, 32, 16) ---
function New-IconPng([int]$sz) {
  $ib = New-Object System.Drawing.Bitmap($sz, $sz)
  $ig = [System.Drawing.Graphics]::FromImage($ib)
  try {
    $ig.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $ig.Clear([System.Drawing.Color]::Transparent)
    $pad = [float]$sz * 0.06
    $rad = [float]$sz * 0.22
    $bp = New-RoundedRect $pad $pad ($sz - 2 * $pad) ($sz - 2 * $pad) $rad
    $bb = New-Object System.Drawing.SolidBrush((New-Color '#1db954'))
    $ig.FillPath($bb, $bp)
    $bb.Dispose()
    $bp.Dispose()

    $barB = New-Object System.Drawing.SolidBrush((New-Color '#0b0b0b'))
    $ratios = @(0.28, 0.48, 0.62, 0.40, 0.24)
    $bw = [float]$sz * 0.085
    $gap = [float]$sz * 0.055
    $totalW = ($ratios.Count * $bw) + (($ratios.Count - 1) * $gap)
    $sx = ($sz - $totalW) / 2.0
    for ($i = 0; $i -lt $ratios.Count; $i++) {
      $bh = [float]$sz * $ratios[$i]
      $bx = $sx + $i * ($bw + $gap)
      $by = ($sz - $bh) / 2.0
      $p = New-RoundedRect $bx $by $bw $bh ($bw / 2.0)
      $ig.FillPath($barB, $p)
      $p.Dispose()
    }
    $barB.Dispose()

    $ms = New-Object System.IO.MemoryStream
    $ib.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $bytes = $ms.ToArray()
    $ms.Dispose()
    return ,$bytes
  } finally {
    $ig.Dispose()
    $ib.Dispose()
  }
}

$sizes = @(16, 32, 48, 64, 256)
$pngs = @()
foreach ($s in $sizes) { $pngs += , (New-IconPng $s) }

$icoPath = Join-Path $outDir 'klang.ico'
$fs = [System.IO.File]::Create($icoPath)
$bwOut = New-Object System.IO.BinaryWriter($fs)
try {
  # ICONDIR header
  $bwOut.Write([uint16]0)
  $bwOut.Write([uint16]1)
  $bwOut.Write([uint16]$sizes.Count)

  $offset = 6 + (16 * $sizes.Count)
  for ($i = 0; $i -lt $sizes.Count; $i++) {
    $s = $sizes[$i]
    $data = $pngs[$i]
    $bwOut.Write([byte]($(if ($s -ge 256) { 0 } else { $s })))
    $bwOut.Write([byte]($(if ($s -ge 256) { 0 } else { $s })))
    $bwOut.Write([byte]0)
    $bwOut.Write([byte]0)
    $bwOut.Write([uint16]1)
    $bwOut.Write([uint16]32)
    $bwOut.Write([uint32]$data.Length)
    $bwOut.Write([uint32]$offset)
    $offset += $data.Length
  }
  foreach ($data in $pngs) { $bwOut.Write([byte[]]$data) }
} finally {
  $bwOut.Dispose()
  $fs.Dispose()
}
Write-Host "Generated klang.ico in $outDir"
