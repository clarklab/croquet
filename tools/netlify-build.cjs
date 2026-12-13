// Netlify build step: make social meta URLs absolute (Facebook/Twitter/iMessage require it).
const fs = require('fs');
const path = require('path');
const site = (process.env.URL || '').replace(/\/$/, '');
const file = path.join(__dirname, '..', 'public', 'index.html');
if (!site) { console.log('No $URL set; leaving relative meta URLs.'); process.exit(0); }
let html = fs.readFileSync(file, 'utf8');
html = html.replace(/content="\/img\/og-image\.png"/g, `content="${site}/img/og-image.png"`);
if (!html.includes('property="og:url"')) html = html.replace('<meta property="og:type"', `<meta property="og:url" content="${site}/">\n<meta property="og:type"`);
if (!html.includes('rel="canonical"')) html = html.replace('<link rel="manifest"', `<link rel="canonical" href="${site}/">\n<link rel="manifest"`);
fs.writeFileSync(file, html);
console.log('Social meta URLs set to', site);
