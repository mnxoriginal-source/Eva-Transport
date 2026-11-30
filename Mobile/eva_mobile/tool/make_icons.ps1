# Builds the app icon / splash images from assets/images/logo.png (643x360, bus + "EVA TRANSPORTATION" on yellow).
# Run from Mobile/eva_mobile:  powershell -File tool/make_icons.ps1   then   dart run flutter_launcher_icons; dart run flutter_native_splash:create
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'assets\icon'
New-Item -ItemType Directory -Force $out | Out-Null
$logo = [System.Drawing.Image]::FromFile((Join-Path $root 'assets\images\logo.png'))
$yellow = [System.Drawing.Color]::FromArgb(255, 231, 164, 21)
# The drawing sits in the middle of the logo: a centred square crop keeps all of it.
$side = 330
$src = New-Object System.Drawing.Rectangle ([int](($logo.Width - $side) / 2)), ([int](($logo.Height - $side) / 2)), $side, $side

function Save-Square([string]$name, [int]$size, [double]$scale, [bool]$round) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
  $g.Clear([System.Drawing.Color]::Transparent)
  $brush = New-Object System.Drawing.SolidBrush $yellow
  if ($round) {
    $r = [int]($size * 0.22); $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $p.AddArc(0, 0, $r * 2, $r * 2, 180, 90); $p.AddArc($size - $r * 2, 0, $r * 2, $r * 2, 270, 90)
    $p.AddArc($size - $r * 2, $size - $r * 2, $r * 2, $r * 2, 0, 90); $p.AddArc(0, $size - $r * 2, $r * 2, $r * 2, 90, 90); $p.CloseFigure()
    $g.FillPath($brush, $p)
    $g.SetClip($p) # the logo (yellow background too) stays inside the rounded tile
  } else { $g.FillRectangle($brush, 0, 0, $size, $size) }
  $d = [int]($size * $scale); $o = [int](($size - $d) / 2)
  $g.DrawImage($logo, (New-Object System.Drawing.Rectangle $o, $o, $d, $d), $src, [System.Drawing.GraphicsUnit]::Pixel)
  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  "wrote $name"
}

Save-Square 'icon.png' 1024 1.0 $false          # legacy / iOS icon: full square
Save-Square 'foreground.png' 1024 0.62 $false   # adaptive icon foreground: inside the 66 % safe zone
Save-Square 'splash.png' 768 0.92 $true         # splash: rounded yellow tile
$logo.Dispose()
