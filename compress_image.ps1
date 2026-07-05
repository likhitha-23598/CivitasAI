Add-Type -AssemblyName System.Drawing

$imagePath = "hero.png"
$outputPath = "hero_compressed.png"

try {
    $img = [System.Drawing.Image]::FromFile($imagePath)
    
    # Get original dimensions
    $width = $img.Width
    $height = $img.Height
    
    # Optionally resize to max 800px width while maintaining aspect ratio
    $maxWidth = 800
    if ($width -gt $maxWidth) {
        $newWidth = $maxWidth
        $newHeight = [int]($height * ($maxWidth / $width))
        
        $resized = New-Object System.Drawing.Bitmap($newWidth, $newHeight)
        $graphics = [System.Drawing.Graphics]::FromImage($resized)
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.DrawImage($img, 0, 0, $newWidth, $newHeight)
        
        $resized.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
        $graphics.Dispose()
        $resized.Dispose()
        Write-Host "Resized and compressed to $outputPath"
    } else {
        # Just re-save with compression
        $img.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
        Write-Host "Compressed to $outputPath"
    }
    
    $img.Dispose()
    
    # Show file sizes
    $originalSize = (Get-Item $imagePath).Length
    $compressedSize = (Get-Item $outputPath).Length
    $savings = $originalSize - $compressedSize
    $percentSaved = [math]::Round(($savings / $originalSize) * 100, 1)
    
    Write-Host "Original: $([math]::Round($originalSize/1KB, 1)) KB"
    Write-Host "Compressed: $([math]::Round($compressedSize/1KB, 1)) KB"
    Write-Host "Saved: $([math]::Round($savings/1KB, 1)) KB ($percentSaved%)"
    
} catch {
    Write-Error "Error compressing image: $($_.Exception.Message)"
}

