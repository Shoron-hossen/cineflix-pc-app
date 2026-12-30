/**
 * Generate app icons from cineflix-logo.jpeg
 * Outputs:
 *   build/icon.png (512x512)
 *   build/icon.ico (Windows)
 *   build/icon.icns (macOS)
 *   public/sized/*.png (16-512)
 */
const sharp = require("sharp");
const png2icons = require("png2icons");
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "public", "cineflix-logo.jpeg");
const BUILD = path.join(__dirname, "build");
const SIZED = path.join(__dirname, "public", "sized");

const SIZES = [16, 32, 48, 64, 128, 256, 512];

async function main() {
  console.log("Reading source image:", SRC);
  const srcBuf = fs.readFileSync(SRC);

  // Ensure directories exist
  fs.mkdirSync(BUILD, { recursive: true });
  fs.mkdirSync(SIZED, { recursive: true });

  // Generate sized PNGs
  for (const size of SIZES) {
    const png = await sharp(srcBuf)
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 1 } })
      .png()
      .toBuffer();
    const outFile = path.join(SIZED, `${size}x${size}.png`);
    fs.writeFileSync(outFile, png);
    console.log(`  Created ${outFile}`);
  }

  // Generate build/icon.png (512x512)
  const iconPng = await sharp(srcBuf)
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 1 } })
    .png()
    .toBuffer();
  fs.writeFileSync(path.join(BUILD, "icon.png"), iconPng);
  console.log("  Created build/icon.png (512x512)");

  // Generate .ico (Windows) — needs 16, 32, 48, 256
  const icoSizes = [16, 32, 48, 256];
  const icoPngs = [];
  for (const size of icoSizes) {
    const png = await sharp(srcBuf)
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 1 } })
      .png()
      .toBuffer();
    icoPngs.push(png);
  }
  // png2icons expects individual PNGs for each size
  // We'll create a combined approach: use the 256 PNG as base and let png2icons handle it
  const icoBuf = png2icons.createICO(icoPngs[icoPngs.length - 1], null, png2icons.BILINEAR, false, true);
  if (icoBuf) {
    fs.writeFileSync(path.join(BUILD, "icon.ico"), icoBuf);
    console.log("  Created build/icon.ico");
  } else {
    console.log("  WARNING: .ico generation failed, trying alternative...");
    // Fallback: just use the 256px PNG renamed
    fs.writeFileSync(path.join(BUILD, "icon.ico"), icoPngs[icoPngs.length - 1]);
  }

  // Generate .icns (macOS)
  const icnsBuf = png2icons.createICNS(icoPngs[icoPngs.length - 1], png2icons.BILINEAR);
  if (icnsBuf) {
    fs.writeFileSync(path.join(BUILD, "icon.icns"), icnsBuf);
    console.log("  Created build/icon.icns");
  } else {
    console.log("  WARNING: .icns generation failed");
  }

  console.log("\nDone! All icons generated.");
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
