Add-Type -AssemblyName System.Drawing

$srcPath = Join-Path $PSScriptRoot "..\src\assets\LogoApp.png"
$resPath = Join-Path $PSScriptRoot "..\android\app\src\main\res"

if (-not (Test-Path $srcPath)) {
    Write-Error "No se encontro la imagen en $srcPath"
    exit 1
}

$sizes = @{
    "mipmap-mdpi" = 48
    "mipmap-hdpi" = 72
    "mipmap-xhdpi" = 96
    "mipmap-xxhdpi" = 144
    "mipmap-xxxhdpi" = 192
}

$sourceImage = [System.Drawing.Image]::FromFile($srcPath)
Write-Host "Cargada imagen original: $($sourceImage.Width)x$($sourceImage.Height)"

foreach ($folder in $sizes.Keys) {
    $dim = $sizes[$folder]
    $targetDir = Join-Path $resPath $folder
    if (-not (Test-Path $targetDir)) {
        New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
    }

    # 1. Standard ic_launcher.png
    $destBitmap = New-Object System.Drawing.Bitmap($dim, $dim)
    $graphics = [System.Drawing.Graphics]::FromImage($destBitmap)
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.Clear([System.Drawing.Color]::Transparent)
    $graphics.DrawImage($sourceImage, 0, 0, $dim, $dim)
    $graphics.Dispose()

    $launcherPath = Join-Path $targetDir "ic_launcher.png"
    $destBitmap.Save($launcherPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $destBitmap.Dispose()

    # 2. Round ic_launcher_round.png (with circular clip)
    $roundBitmap = New-Object System.Drawing.Bitmap($dim, $dim)
    $roundGraphics = [System.Drawing.Graphics]::FromImage($roundBitmap)
    $roundGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $roundGraphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $roundGraphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $roundGraphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $roundGraphics.Clear([System.Drawing.Color]::Transparent)

    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddEllipse(0, 0, $dim, $dim)
    $roundGraphics.SetClip($path)
    $roundGraphics.DrawImage($sourceImage, 0, 0, $dim, $dim)
    $path.Dispose()
    $roundGraphics.Dispose()

    $roundPath = Join-Path $targetDir "ic_launcher_round.png"
    $roundBitmap.Save($roundPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $roundBitmap.Dispose()

    Write-Host "Generados iconos para $folder ($dim x $dim)"
}

$sourceImage.Dispose()
Write-Host "Iconos actualizados exitosamente."

