import sharp from 'sharp'

// The entire gallery uses one texture and a single set of mip levels.
await sharp('art/gallery.png')
  .resize({ width: 1024 })
  .webp({ quality: 85, alphaQuality: 32 })
  .toFile('public/gallery.webp')
