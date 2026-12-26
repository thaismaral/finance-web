// Turns the web build (npx expo export -p web --output-dir site) into an app for the iPhone:
// - "Adicionar à Tela de Início" in Safari opens it full screen, with its own icon and the name "Finance";
// - the fonts of the app;
// - it opens even without internet (a small "service worker" keeps a copy of the files);
// - any address of the app opens it (404.html), for GitHub Pages.
// The site lives at the address in app.json → experiments.baseUrl (GitHub Pages: /finance-web).
// Run it with:  npm run site   (it does the export and this, and leaves everything in the "site" folder).
// The data is never in these files: it stays only in the iPhone, inside the app.
const fs = require('fs');
const path = require('path');

const site = path.resolve(process.argv[2] || 'site');
const root = path.join(__dirname, '..');
const version = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const base = ((app.experiments && app.experiments.baseUrl) || '').replace(/\/$/, ''); // "/finance-web"
const B = `${base}/`; // "/finance-web/"

// Icons and fonts
fs.mkdirSync(path.join(site, 'fonts'), { recursive: true });
for (const name of ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
  fs.copyFileSync(path.join(root, 'assets', 'web', name), path.join(site, name));
}
const FONTS = ['DMSans-Regular', 'DMSans-SemiBold', 'DMSans-Bold', 'Fraunces-SemiBold'];
for (const name of FONTS) {
  fs.copyFileSync(path.join(root, 'assets', 'fonts', `${name}.ttf`), path.join(site, 'fonts', `${name}.ttf`));
}

// What the iPhone reads to make it an app
fs.writeFileSync(path.join(site, 'manifest.webmanifest'), JSON.stringify({
  name: 'Finance',
  short_name: 'Finance',
  lang: 'pt-BR',
  start_url: B,
  scope: B,
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#FFFFFF',
  theme_color: '#FFFFFF',
  icons: [
    { src: `${B}icon-192.png`, sizes: '192x192', type: 'image/png' },
    { src: `${B}icon-512.png`, sizes: '512x512', type: 'image/png' },
    { src: `${B}icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));

const head = `
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Finance" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="theme-color" content="#FFFFFF" />
    <meta name="format-detection" content="telephone=no" />
    <link rel="manifest" href="${B}manifest.webmanifest" />
    <link rel="apple-touch-icon" href="${B}apple-touch-icon.png" />
    <style>
      ${FONTS.map((name) => `@font-face { font-family: '${name}'; src: url('${B}fonts/${name}.ttf') format('truetype'); font-display: swap; }`).join('\n      ')}
      html, body { background: #FFFFFF; overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }
      body { -webkit-text-size-adjust: 100%; }
    </style>`;

const indexPath = path.join(site, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
html = html
  .replace('<html lang="en">', '<html lang="pt-BR">')
  .replace(/<meta name="viewport"[^>]*>/, '')
  .replace('<title>', `${head}\n    <title>`)
  .replace(' You need to enable JavaScript to run this app. ', ' Ative o JavaScript pra usar o Finance. ')
  .replace('</body>', `<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('${B}sw.js', { scope: '${B}' });</script>\n</body>`);
fs.writeFileSync(indexPath, html);

// Copy of every file, so the app opens without internet. A new version replaces the old copy.
function list(folder, prefix = '') {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const relative = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) return list(path.join(folder, entry.name), relative);
    return ['/sw.js', '/metadata.json'].includes(relative) ? [] : [relative];
  });
}
const files = [B, ...list(site).filter((file) => !['/index.html', '/404.html', '/.nojekyll'].includes(file)).map((file) => base + file)];
fs.writeFileSync(path.join(site, 'sw.js'), `// Keeps a copy of the app's files (never your data), so it opens without internet.
const CACHE = 'finance-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    // The page: the newest one when there is internet, the saved one when there isn't.
    event.respondWith(fetch(request).catch(() => caches.match('${B}')));
    return;
  }
  event.respondWith(caches.match(request).then((saved) => saved || fetch(request)));
});
`);

// GitHub Pages: an address it doesn't know (like /finance-web/projecao) shows this copy of the app.
fs.copyFileSync(indexPath, path.join(site, '404.html'));
fs.writeFileSync(path.join(site, '.nojekyll'), '');
console.log(`Pronto: a pasta "${path.basename(site)}" é o app da web (versão ${version}).`);
