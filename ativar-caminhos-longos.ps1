# Turns on long file names in Windows (more than 260 characters).
# The Android build needs it. It asks for administrator permission (the Windows question
# "Do you want to allow this app to make changes?": answer Yes). Restart the computer after.
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
    Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit
}
New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name 'LongPathsEnabled' -Value 1 -PropertyType DWORD -Force | Out-Null
$value = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem').LongPathsEnabled
if ($value -eq 1) {
    Write-Host 'Pronto! Nomes de arquivo longos ligados.' -ForegroundColor Green
    Write-Host 'Agora REINICIE o computador e depois rode o run.bat de novo.' -ForegroundColor Yellow
} else {
    Write-Host 'Não consegui ligar. Me mande um print desta janela.' -ForegroundColor Red
}
Start-Sleep -Seconds 30
