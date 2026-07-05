Add-Type -AssemblyName System.Drawing

$imagePath = "hero.png"
$outputPath = "hero_optimized.png"

try {
    $img = [System.Drawing.Image]::FromFile($imagePath)
    
    # Get original dimensions
    $width = $img.Width
    $height = $img.Height
    
    Write-Host "Original dimensions: ${width}x${height}"
    
    # Create a new bitmap with the same dimensions
    $optimized = New-Object System.Drawing.Bitmap($width, $height)
    $graphics = [System.Drawing.Graphics]::FromImage($optimized)
    
    # Set high quality settings
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    
    # Draw the original image onto the new bitmap
    $graphics.DrawImage($img, 0, 0, $width, $height)
    
    # Save with PNG format
    $optimized.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    
    # Clean up
    $graphics.Dispose()
    $optimized.Dispose()
    $img.Dispose()
    
    # Show file sizes
    $originalSize = (Get-Item $imagePath).Length
    $optimizedSize = (Get-Item $outputPath).Length
    $savings = $originalSize - $optimizedSize
    $percentSaved = [math]::Round(($savings / $originalSize) * 100, 1)
    
    Write-Host "Optimized to $outputPath"
    Write-Host "Original: $([math]::Round($originalSize/1KB, 1)) KB"
    Write-Host "Optimized: $([math]::Round($optimizedSize/1KB, 1)) KB"
    Write-Host "Saved: $([math]::Round($savings/1KB, 1)) KB ($percentSaved%)"
    
} catch {
    Write-Error "Error optimizing image: $($_.Exception.Message)"
}

