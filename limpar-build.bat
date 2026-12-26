@echo off
rem Apaga a copia de compilacao que fica fora do OneDrive (C:\fin).
rem Use quando o run.bat der um erro estranho: a proxima vez ele recria tudo (demora mais).
rem Nao apaga o seu codigo nem os dados do app no celular.
echo Apagando C:\fin ...
taskkill /IM java.exe /F >nul 2>&1
rmdir /S /Q "C:\fin"
rem A pasta antiga, de antes de mudar pra C:\fin
rmdir /S /Q "%LOCALAPPDATA%\FinanceBuild" >nul 2>&1
echo Pronto.
timeout /t 10
