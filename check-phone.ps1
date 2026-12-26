# Checks whether the computer can see the phone to install the app.
# The result is saved to phone-log.txt.
$root = $PSScriptRoot
$log  = Join-Path $root 'phone-log.txt'
$adb  = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
Set-Content -Path $log -Value "=== Verificar celular - $(Get-Date) ===" -Encoding UTF8
function Write-Log($text) { Write-Host $text; Add-Content -Path $log -Value $text -Encoding UTF8 }

Write-Log "adb existe: $(Test-Path $adb)"
Write-Log '--- adb devices -l ---'
& $adb kill-server 2>&1 | Out-Null
& $adb start-server 2>&1 | ForEach-Object { Write-Log "$_" }
Start-Sleep -Seconds 3
& $adb devices -l 2>&1 | ForEach-Object { Write-Log "$_" }
Write-Log '=== FIM ==='
Write-Host ''
Write-Host 'Terminou. Esta janela fecha sozinha em 10 segundos.' -ForegroundColor Green
Start-Sleep -Seconds 10
