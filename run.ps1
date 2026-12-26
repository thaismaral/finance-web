# Builds Finance and installs it on the phone connected by USB.
# The code stays in OneDrive, but the build happens in a copy OUTSIDE it, in C:\fin:
# - OneDrive locks files while syncing, and node_modules has thousands of files;
# - the Android C++ build creates very long file names, and Windows refuses names
#   longer than 260 characters. A short folder like C:\fin keeps them under the limit.
# The result is saved to run-log.txt.
$root = $PSScriptRoot
$log  = Join-Path $root 'run-log.txt'
$work = 'C:\fin'
$sdk  = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$jdk  = Join-Path $env:LOCALAPPDATA 'Android\openjdk'
$adb  = Join-Path $sdk 'platform-tools\adb.exe'
$app  = 'com.dayane.finance'
# CMake 3.31.6 comes with a newer Ninja (1.12.1), which accepts long file names.
# The Android default (CMake 3.22.1) does not, even with long names turned on in Windows.
$cmakeVersion = '3.31.6'

Set-Content -Path $log -Value "=== Rodar no celular - $(Get-Date) ===" -Encoding UTF8
function Write-Log($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color; Add-Content -Path $log -Value $text -Encoding UTF8 }
function Stop-WithError($text) {
    Write-Log $text 'Red'
    Add-Content -Path $log -Value '<<< código de saída: 1' -Encoding UTF8
    Write-Host ''
    Write-Host 'Esta janela fecha sozinha em 60 segundos.' -ForegroundColor Yellow
    Start-Sleep -Seconds 60
    exit 1
}
# Runs a command and writes everything it says to the log.
function Invoke-Logged([scriptblock]$command) {
    & $command 2>&1 | ForEach-Object { Write-Log "$_" }
    return $LASTEXITCODE
}

# 1. Tools
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Stop-WithError 'Não achei o Node.js. Instale a versão LTS em https://nodejs.org (tudo padrão) e rode o run.bat de novo.'
}
Write-Log "Node.js $(node -v)" 'Green'
if (-not (Test-Path $adb)) {
    Stop-WithError "Não achei o Android SDK em $sdk. Ele vem junto com o Visual Studio (o mesmo do Habit Check)."
}
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
if (Test-Path $jdk) { $env:JAVA_HOME = $jdk }
if (-not $env:JAVA_HOME) { Stop-WithError 'Não achei o Java (JDK). Ele vem junto com o Visual Studio (o mesmo do Habit Check).' }
$env:Path = "$sdk\platform-tools;$env:JAVA_HOME\bin;$env:Path"
Write-Log "Java em $env:JAVA_HOME" 'Green'

# Long file names must be turned on in Windows (ativar-caminhos-longos.bat, once).
$longPaths = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -ErrorAction SilentlyContinue).LongPathsEnabled
if ($longPaths -ne 1) {
    Stop-WithError 'O Windows ainda não aceita nomes de arquivo longos. Dê dois cliques no ativar-caminhos-longos.bat (uma vez só), reinicie o computador e rode o run.bat de novo.'
}
Write-Log 'Nomes de arquivo longos: ligado' 'Green'

# CMake 3.31.6 (installed once, with the SDK's own installer when it exists;
# if not, the build downloads it by itself).
if (-not (Test-Path (Join-Path $sdk "cmake\$cmakeVersion"))) {
    $sdkmanager = Get-ChildItem (Join-Path $sdk 'cmdline-tools') -Recurse -Filter 'sdkmanager.bat' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($sdkmanager) {
        Write-Log "Instalando o CMake $cmakeVersion (uma vez só)..." 'Green'
        $null = Invoke-Logged { 'y', 'y', 'y', 'y', 'y' | & $sdkmanager.FullName --install "cmake;$cmakeVersion" }
    }
}

# 2. Copy the code to the build folder (outside OneDrive)
Write-Log "Copiando o código para $work ..." 'Green'
New-Item -ItemType Directory -Force -Path $work | Out-Null
# Only the top folders are skipped (full paths, source and copy): a plain "android" would also skip
# modules\bank-notifications\android, the part that reads the bank notifications.
$skip = foreach ($name in 'node_modules', 'android', '.expo', '.git', 'dist') { (Join-Path $root $name); (Join-Path $work $name) }
robocopy $root $work /MIR /XD $skip /XF *-log.txt cmake-version.txt /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { Stop-WithError 'Não consegui copiar o código (robocopy).' }
Set-Location $work

# 3. Libraries (the first time downloads a lot)
Write-Log 'Baixando as bibliotecas (npm install)...' 'Green'
if ((Invoke-Logged { npm install --no-audit --no-fund --legacy-peer-deps }) -ne 0) { Stop-WithError 'O npm install deu erro. O detalhe está acima, no run-log.txt.' }

# 4. The phone
$phone = $null
$lastHint = ''
for ($try = 0; $try -lt 60 -and -not $phone; $try++) {
    $lines = @(& $adb devices | Where-Object { $_ -match '^\S+\s+\S+$' -and $_ -notmatch '^emulator-' })
    $ready = @($lines | Where-Object { $_ -match '\sdevice$' })
    if ($ready.Count -gt 0) { $phone = ($ready[0] -split '\s+')[0]; break }
    if ($lines -match 'unauthorized') {
        $hint = 'Desbloqueie o celular e toque em PERMITIR na pergunta "Permitir depuração USB?".'
    } else {
        $hint = 'Não encontrei o celular. Desbloqueie a tela, tire o cabo e ligue de novo.'
    }
    if ($hint -ne $lastHint) { Write-Log $hint 'Yellow'; Write-Log 'Esperando o celular...'; $lastHint = $hint }
    Start-Sleep -Seconds 2
}
if (-not $phone) { Stop-WithError 'O celular não apareceu. Confira o cabo e a Depuração USB (Opções do desenvolvedor) e rode de novo.' }
Write-Log "Celular encontrado: $phone" 'Green'

# 5. Android project + build (the first time takes 15-30 minutes: it downloads Gradle and Android parts)
$env:CI = '1'
Write-Log 'Preparando o projeto Android (expo prebuild)...' 'Green'
if ((Invoke-Logged { npx expo prebuild --platform android --no-install }) -ne 0) { Stop-WithError 'O expo prebuild deu erro. O detalhe está no run-log.txt.' }
Set-Location (Join-Path $work 'android')
# The C++ part must be rebuilt from zero when the CMake version changes.
$cmakeMark = Join-Path $work 'cmake-version.txt'
if (-not (Test-Path $cmakeMark) -or (Get-Content $cmakeMark -Raw).Trim() -ne $cmakeVersion) {
    Remove-Item (Join-Path $work 'android\app\.cxx') -Recurse -Force -ErrorAction SilentlyContinue
    Set-Content -Path $cmakeMark -Value $cmakeVersion
}
Write-Log 'Compilando (demora; a primeira vez bem mais)...' 'Green'
# Only for 64-bit phones (arm64-v8a, like the Galaxy S25): builds 4 times faster.
if ((Invoke-Logged { .\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a "-Pandroid.cmakeVersion=$cmakeVersion" }) -ne 0) { Stop-WithError 'A compilação deu erro. O detalhe está no run-log.txt.' }

# 6. Install and open
$apk = Join-Path $work 'android\app\build\outputs\apk\release\app-release.apk'
Write-Log 'Instalando no celular...' 'Green'
$result = (& $adb -s $phone install -r $apk 2>&1 | ForEach-Object { "$_" }) -join "`n"
Write-Log $result
if ($result -notmatch '(?m)^Success') { Stop-WithError 'Não consegui instalar no celular. O detalhe está acima.' }
& $adb -s $phone shell monkey -p $app -c android.intent.category.LAUNCHER 1 2>&1 | Out-Null

# A copy of the installer, in case you want to install without the cable later.
Copy-Item $apk (Join-Path $root 'Finance.apk') -Force -ErrorAction SilentlyContinue

Add-Content -Path $log -Value '<<< código de saída: 0' -Encoding UTF8
Write-Host ''
Write-Log 'Pronto! O Finance foi instalado e aberto no celular. Esta janela fecha sozinha em 15 segundos.' 'Green'
Start-Sleep -Seconds 15
