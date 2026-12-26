$shell = New-Object -COMObject Shell.Application
$folder = $shell.Namespace((Get-Item "frontend\public").FullName)
$file = $folder.ParseName("anime_walk.mp4")
0..320 | ForEach-Object {
    $name = $folder.GetDetailsOf($null, $_)
    $val = $folder.GetDetailsOf($file, $_)
    if ($name -match 'width|height|frame|dimension|resolution') {
        Write-Host "$name : $val"
    }
}
