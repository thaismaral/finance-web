# Sends this folder to Dayane's GitHub repository. Cloudflare Pages sees it and updates the site by itself.
# The first time, it asks for the address of the (empty) repository you created on github.com.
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
  $url = Read-Host 'Cole o endereço do repositório novo (ex.: https://github.com/seu-usuario/finance-dayane.git)'
  if (-not $url) { Say 'Nada foi enviado.' 'Yellow'; exit 1 }
  git remote add origin $url.Trim()
}

git add -A
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  git commit -m ("Atualização " + (Get-Date -Format 'dd/MM/yyyy HH:mm')) | Out-Null
}

git push -u origin main
if ($LASTEXITCODE -eq 0) {
  Say 'Pronto! Em uns 3 minutos o site da Dayane já está atualizado.' 'Green'
} else {
  Say 'Não consegui enviar. Veja a mensagem acima (às vezes é só entrar na conta do GitHub na janela que abriu).' 'Red'
}
