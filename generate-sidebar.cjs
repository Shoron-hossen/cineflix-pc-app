/**
 * Generate NSIS installer sidebar as PNG.
 * electron-builder auto-converts PNG to BMP for NSIS.
 * Dimensions: 164x314 (standard NSIS sidebar size).
 */
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "public", "cineflix-logo.jpeg");
const OUT_PNG = path.join(__dirname, "public", "installer-sidebar.png");
const OUT_BMP_BUILD = path.join(__dirname, "build", "installer-sidebar.bmp");

const WIDTH = 164;
const HEIGHT = 314;

async function main() {
  const logoSize = 120;
  const logoX = Math.floor((WIDTH - logoSize) / 2);
  const logoY = 50;

  // Create the sidebar as a PNG using sharp compositing
  const logoBuf = await sharp(SRC)
    .resize(logoSize, logoSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 1 } })
    .toBuffer();

  const result = await sharp({
    create: {
      width: WIDTH,
      height: HEIGHT,
      channels: 3,
      background: { r: 0, g: 0, b: 0 }
    }
  })
    .composite([{
      input: logoBuf,
      left: logoX,
      top: logoY
    }])
    .png()
    .toBuffer();

  fs.writeFileSync(OUT_PNG, result);
  console.log(`Created ${OUT_PNG} (${result.length} bytes)`);

  // Also write BMP version to build/
  // Generate BMP manually for NSIS compatibility
  const logoRaw = await sharp(SRC)
    .resize(logoSize, logoSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 1 } })
    .raw()
    .toBuffer();

  const canvas = Buffer.alloc(WIDTH * HEIGHT * 3, 0);
  for (let y = 0; y < logoSize; y++) {
    for (let x = 0; x < logoSize; x++) {
      const srcIdx = (y * logoSize + x) * 3;
      const r = logoRaw[srcIdx];
      const g = logoRaw[srcIdx + 1];
      const b = logoRaw[srcIdx + 2];
      if (r < 5 && g < 5 && b < 5) continue;
      const dstX = logoX + x;
      const dstY = logoY + y;
      if (dstX >= WIDTH || dstY >= HEIGHT) continue;
      const dstIdx = (dstY * WIDTH + dstX) * 3;
      canvas[dstIdx] = b;
      canvas[dstIdx + 1] = g;
      canvas[dstIdx + 2] = r;
    }
  }

  // Flip rows for BMP (bottom-to-top)
  const rowSize = WIDTH * 3;
  const flipped = Buffer.alloc(canvas.length);
  for (let y = 0; y < HEIGHT; y++) {
    canvas.copy(flipped, (HEIGHT - 1 - y) * rowSize, y * rowSize, y * rowSize + rowSize);
  }

  const pixelDataSize = flipped.length;
  const headerSize = 54;
  const bmp = Buffer.alloc(headerSize + pixelDataSize);
  bmp.write("BM", 0);
  bmp.writeUInt32LE(headerSize + pixelDataSize, 2);
  bmp.writeUInt32LE(headerSize, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(WIDTH, 18);
  bmp.writeInt32LE(HEIGHT, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.writeUInt32LE(0, 30);
  bmp.writeUInt32LE(pixelDataSize, 34);
  bmp.writeInt32LE(2835, 38);
  bmp.writeInt32LE(2835, 42);
  bmp.writeUInt32LE(0, 46);
  bmp.writeUInt32LE(0, 50);
  flipped.copy(bmp, headerSize);

  fs.writeFileSync(OUT_BMP_BUILD, bmp);
  console.log(`Created ${OUT_BMP_BUILD} (${bmp.length} bytes, ${WIDTH}x${HEIGHT})`);
}

main().catch(console.error);
