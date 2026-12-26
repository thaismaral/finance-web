# Finance da Dayane (versão pro iPhone)

Esta pasta é o app da Dayane: abre pelo Safari do iPhone, com fundo branco, cores primavera quente
e "Oi, Dayane". Os dados dela ficam **só no iPhone dela**. Nada disso vai pra internet.

Funciona assim: esta pasta vai pra um repositório no GitHub e o **Cloudflare Pages** (grátis)
monta o site sozinho toda vez que o repositório muda.

## Na primeira vez

### 1. Criar o repositório no GitHub
1. Entre em github.com, clique em **New repository**.
2. Nome: por exemplo `finance-dayane`. Pode deixar **Private**.
3. **Não** marque nada (README, .gitignore, licença). Clique em **Create repository**.
4. Copie o endereço que aparece (termina em `.git`).

### 2. Mandar esta pasta pro repositório
1. Dê dois cliques em **publicar.bat**.
2. Cole o endereço quando ele pedir.
3. Se abrir uma janela do GitHub, entre na sua conta.

### 3. Ligar o Cloudflare Pages
1. Crie uma conta grátis em cloudflare.com.
2. Vá em **Workers & Pages** → criar → **Pages** → **conectar ao Git** (Connect to Git).
3. Autorize o GitHub e escolha o repositório `finance-dayane`.
4. Nas configurações de build:
   - Build command: `npm run site`
   - Build output directory: `site`
5. Salve. Em uns 3 minutos ele te dá um endereço tipo `finance-dayane.pages.dev`.

### 4. No iPhone da Dayane
1. Abrir o endereço no **Safari**.
2. Tocar em **Compartilhar** (quadradinho com a seta) → **Adicionar à Tela de Início**.
3. Daqui pra frente, abrir **sempre pelo ícone** (os dados do ícone e os do Safari ficam separados).
4. De vez em quando: nuvenzinha no topo do Início → **Salvar backup** → escolher o **Google Drive**.
   (O app do Google Drive precisa estar instalado no iPhone.)

## Pra atualizar depois
Mudou algo no app? Dê dois cliques em **publicar.bat**. Em uns 3 minutos o site já está novo.
Os dados da Dayane não somem: o endereço é o mesmo.

## O que não existe no iPhone
- Ler notificações dos bancos (a Apple não deixa): ela lança pelo **+** ou importa o extrato.
- Widget.
- Backup automático: o backup é um arquivo que ela salva pela nuvenzinha.
