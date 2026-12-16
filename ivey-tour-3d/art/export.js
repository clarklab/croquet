import sharp from 'sharp'
for (const name of [
  'club',
  'title',
  'manor',
  'amber',
  'bay',
  'gardens',
  'turf',
]) {
  await sharp('art/' + name + (name === 'club' ? 'HD' : '') + '.png')
    .webp({ quality: name === 'turf' ? 82 : 91 })
    .toFile('public/' + name + '.webp')
}
await sharp('art/preston.png')
  .webp({ quality: 94 })
  .toFile('public/preston.webp')
// Compose the social card separately so crawlers don't capture interactive UI.
const picture = await sharp('art/thomasHD.png')
  .resize({ height: 652 })
  .extract({ left: 0, top: 0, width: 522, height: 612 })
  .png()
  .toBuffer()
const title = await sharp('art/title.png')
  .resize({ width: 705 })
  .png()
  .toBuffer()
await sharp('art/clubHD.png')
  .resize(1200, 630)
  .composite([
    { input: picture, top: 18, left: 673 },
    { input: title, top: 72, left: 26 },
  ])
  .jpeg({ quality: 93, chromaSubsampling: '4:4:4' })
  .toFile('public/social.jpg')
const ball =
  Buffer.from(`<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
<defs><radialGradient id="red" cx="33%" cy="23%" r="79%"><stop stop-color="#ff9492"/><stop offset=".27" stop-color="#ff292b"/><stop offset=".68" stop-color="#c00412"/><stop offset="1" stop-color="#620621"/></radialGradient></defs>
<rect width="512" height="512" rx="100" fill="#081a3c"/>
<g transform="rotate(-22 256 256)">
<circle cx="256" cy="256" r="202" fill="url(#red)" stroke="white" stroke-width="13"/>
<path d="M55 231Q256 304 457 231M55 269Q256 342 457 269" fill="none" stroke="#ffd529" stroke-width="21"/>
<ellipse cx="204" cy="130" rx="50" ry="17" fill="white" opacity=".78"/>
</g></svg>`)
for (const [name, size] of [
  ['icon', 64],
  ['touch', 180],
  ['icon-192', 192],
  ['icon-512', 512],
]) {
  await sharp(ball)
    .resize(size, size)
    .png()
    .toFile('public/' + name + '.png')
}
for (const name of ['face', 'polo']) {
  await sharp('art/' + (name === 'face' ? 'headHD' : 'poloHD') + '.png')
    .resize({ width: name === 'face' ? 1774 : 1024 })
    .webp({ quality: 93 })
    .toFile('public/' + name + '.webp')
}
await sharp('art/trousers.png')
  .resize({ width: 640 })
  .webp({ quality: 90 })
  .toFile('public/trousers.webp')
