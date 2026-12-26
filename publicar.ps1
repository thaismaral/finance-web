# Sends this folder to Dayane's GitHub repository. GitHub builds the app and updates the site by itself
# (https://thaismaral.github.io/finance-web/).
# The repository: github.com/thaismaral/finance-web.
Set-Location $PSScriptRoot

function Say($text, $color = 'White') { Write-Host $text -ForegroundColor $color }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Say 'O Git não está instalado neste computador.' 'Red'
  exit 1
}

if (-not (Test-Path '.git')) {
  git init -b main | Out-Null
  Say 'Pasta preparada pro GitHub.' 'Green'
}

$remote = git remote get-url origin 2>$null
if (-not $remote) {
  git remote add origin 'https://github.com/thaismaral/finance-web.git'
}

git add -A
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  git commit -m ("Atualização " + (Get-Date -Format 'dd/MM/yyyy HH:mm')) | Out-Null
}

# If something was changed directly on github.com, bring it here first.
git pull --rebase origin main 2>$null
git push -u origin main
if ($LASTEXITCODE -eq 0) {
  Say 'Pronto! Em uns 3 minutos o site da Dayane já está atualizado: https://thaismaral.github.io/finance-web/' 'Green'
} else {
  Say 'Não consegui enviar. Veja a mensagem acima (às vezes é só entrar na conta do GitHub na janela que abriu).' 'Red'
}
