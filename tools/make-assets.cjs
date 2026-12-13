// Generates og:image, app icons and favicon by rendering the game itself in headless Chromium.
// Usage: node tools/make-assets.cjs   (needs playwright; serves ./public on a random port)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, () => res(srv));
  });
}

const ICON_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f7a36"/><stop offset="1" stop-color="#14401c"/></linearGradient>
    <radialGradient id="ball" cx="0.38" cy="0.34" r="0.7"><stop offset="0" stop-color="#ff8a7a"/><stop offset="0.35" stop-color="#d8342a"/><stop offset="1" stop-color="#6e1410"/></radialGradient>
  </defs>
  <rect width="64" height="64" fill="url(#bg)"/>
  <g opacity="0.28" fill="#0a2a10"><rect x="0" y="0" width="10" height="64"/><rect x="21" y="0" width="10" height="64"/><rect x="42" y="0" width="10" height="64"/></g>
  <!-- hoop -->
  <path d="M14 46 V20 H50 V46" fill="none" stroke="#120a04" stroke-width="7" stroke-linejoin="miter"/>
  <path d="M14 46 V20 H50 V46" fill="none" stroke="#f6f2e6" stroke-width="4" stroke-linejoin="miter"/>
  <rect x="12" y="18" width="40" height="4" fill="#2456c9"/>
  <!-- shadow + ball -->
  <ellipse cx="33" cy="52" rx="13" ry="3.5" fill="#000" opacity="0.4"/>
  <circle cx="32" cy="40" r="13" fill="url(#ball)" stroke="#120a04" stroke-width="2.5"/>
  <circle cx="27" cy="34" r="3" fill="#ffd0c8"/>
  <rect x="2" y="2" width="60" height="60" fill="none" stroke="#f2c94c" stroke-width="3"/>
</svg>`;

(async () => {
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = path.join(ROOT, 'img');
  fs.mkdirSync(out, { recursive: true });

  // --- og:image (1200x630) ---
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(`http://localhost:${port}/?og=1`);
  await page.waitForFunction(() => window.__ogReady === true, null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(out, 'og-image.png') });
  console.log('og-image.png');

  // --- icons: render the 64px pixel-art icon and upscale with nearest-neighbour ---
  const ip = await browser.newPage({ viewport: { width: 600, height: 600 } });
  await ip.setContent('<html><body></body></html>');
  const sizes = [16, 32, 48, 180, 192, 512];
  const data = await ip.evaluate(async ({ svg, sizes }) => {
    const img = new Image();
    img.src = 'data:image/svg+xml;base64,' + btoa(svg);
    await img.decode();
    const base = document.createElement('canvas'); base.width = base.height = 64;
    base.getContext('2d').drawImage(img, 0, 0, 64, 64);
    const res = {};
    for (const s of sizes) {
      const c = document.createElement('canvas'); c.width = c.height = s;
      const g = c.getContext('2d');
      if (s >= 64) { g.imageSmoothingEnabled = false; g.drawImage(base, 0, 0, s, s); }
      else { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, s, s); }
      res[s] = c.toDataURL('image/png');
    }
    // maskable: icon with safe-zone padding
    const m = document.createElement('canvas'); m.width = m.height = 512;
    const mg = m.getContext('2d'); mg.fillStyle = '#14401c'; mg.fillRect(0, 0, 512, 512);
    mg.imageSmoothingEnabled = false; mg.drawImage(base, 64, 64, 384, 384);
    res.maskable = m.toDataURL('image/png');
    return res;
  }, { svg: ICON_SVG, sizes });
  const write = (name, url) => { fs.writeFileSync(path.join(out, name), Buffer.from(url.split(',')[1], 'base64')); console.log(name); };
  write('favicon-16.png', data[16]);
  write('favicon-32.png', data[32]);
  write('apple-touch-icon.png', data[180]);
  write('icon-192.png', data[192]);
  write('icon-512.png', data[512]);
  write('icon-maskable-512.png', data.maskable);
  fs.writeFileSync(path.join(out, 'icon.svg'), ICON_SVG.trim());

  // --- favicon.ico (PNG-in-ICO, 16/32/48) ---
  const pngs = [16, 32, 48].map(s => ({ s, buf: Buffer.from(data[s].split(',')[1], 'base64') }));
  const header = Buffer.alloc(6); header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const dir = pngs.map(({ s, buf }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(s, 0); e.writeUInt8(s, 1); e.writeUInt8(0, 2); e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(buf.length, 8); e.writeUInt32LE(offset, 12);
    offset += buf.length; return e;
  });
  fs.writeFileSync(path.join(ROOT, 'favicon.ico'), Buffer.concat([header, ...dir, ...pngs.map(p => p.buf)]));
  console.log('favicon.ico');

  // --- in-game screenshots for README ---
  await browser.close();
  srv.close();
})();
