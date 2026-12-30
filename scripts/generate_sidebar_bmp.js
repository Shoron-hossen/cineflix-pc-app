const fs = require('fs');
const sharp = require('sharp');

async function makeSidebarBmp(outPath) {
  const width = 164;
  const height = 314;

  // 1. Create a 164x314 dark gradient background with Cineflix branding
  const svgBg = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1c181d"/>
          <stop offset="35%" stop-color="#141116"/>
          <stop offset="70%" stop-color="#0e0c0f"/>
          <stop offset="100%" stop-color="#070608"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="40%" r="50%">
          <stop offset="0%" stop-color="#e50914" stop-opacity="0.35"/>
          <stop offset="60%" stop-color="#e50914" stop-opacity="0.08"/>
          <stop offset="100%" stop-color="#e50914" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bg)"/>
      <rect width="${width}" height="${height}" fill="url(#glow)"/>
      <!-- Bottom subtle line divider -->
      <line x1="163" y1="0" x2="163" y2="${height}" stroke="#2a2428" stroke-width="1"/>
    </svg>
  `);

  // 2. Resize icon to 116x116 maintaining exact 1:1 aspect ratio (unskewed)
  const iconBuf = await sharp('build/icon.png')
    .resize(116, 116, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  // 3. Composite icon at center of the 164x314 canvas (left: 24, top: 75)
  const compositePng = await sharp(svgBg)
    .composite([
      {
        input: iconBuf,
        top: 75,
        left: 24,
      }
    ])
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rawPixels = compositePng.data;
  const channels = compositePng.info.channels; // 3 or 4

  // 4. Encode to 24-bit uncompressed BMP (NSIS standard MUI bitmap)
  const rowSize = Math.floor((24 * width + 31) / 32) * 4; // 164 * 3 = 492
  const pixelDataSize = rowSize * height;
  const fileSize = 54 + pixelDataSize;

  const bmp = Buffer.alloc(fileSize);

  // BITMAPFILEHEADER (14 bytes)
  bmp.write('BM', 0);
  bmp.writeUInt32LE(fileSize, 2);
  bmp.writeUInt32LE(0, 6);
  bmp.writeUInt32LE(54, 10);

  // BITMAPINFOHEADER (40 bytes)
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(width, 18);
  bmp.writeInt32LE(height, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.writeUInt32LE(0, 30); // BI_RGB (uncompressed)
  bmp.writeUInt32LE(pixelDataSize, 34);
  bmp.writeInt32LE(2835, 38); // 72 DPI
  bmp.writeInt32LE(2835, 42); // 72 DPI
  bmp.writeUInt32LE(0, 46);
  bmp.writeUInt32LE(0, 50);

  // Write pixels (bottom-up, BGR)
  let offset = 54;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * channels;
      const r = rawPixels[srcIdx];
      const g = rawPixels[srcIdx + 1];
      const b = rawPixels[srcIdx + 2];
      bmp[offset++] = b;
      bmp[offset++] = g;
      bmp[offset++] = r;
    }
  }

  fs.writeFileSync(outPath, bmp);
  console.log(`Wrote pixel-perfect 164x314 BMP to ${outPath} (${bmp.length} bytes)`);
}

(async () => {
  try {
    await makeSidebarBmp('build/installer-sidebar.bmp');
    await makeSidebarBmp('build/installerSidebar.bmp');
    await makeSidebarBmp('public/installer-sidebar.bmp');
    console.log('All installer sidebar BMPs generated successfully!');
  } catch (err) {
    console.error('Error generating BMP:', err);
    process.exit(1);
  }
})();
