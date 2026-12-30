/**
 * Post-build cleanup: removes non-essential Electron DLLs and files
 * from the win-unpacked directory before the NSIS installer is created.
 *
 * Run after `electron-builder --dir --win` and before the NSIS packaging step.
 */
const fs = require("fs");
const path = require("path");

const unpackedDir = path.join(__dirname, "dist", "win-unpacked");

// Files that are NOT needed for a media-streaming Electron app.
const removeFiles = [
  // Vulkan software fallback – not used when GPU is active
  "vk_swiftshader.dll",
  // License text – not needed at runtime
  "LICENSES.chromium.html",
];

let removed = 0;
for (const file of removeFiles) {
  const fp = path.join(unpackedDir, file);
  if (fs.existsSync(fp)) {
    const size = fs.statSync(fp).size;
    fs.unlinkSync(fp);
    console.log(`  removed ${file} (${(size / 1024 / 1024).toFixed(1)} MB)`);
    removed++;
  }
}

// Also remove unused locale paks (keep only en-US)
const localesDir = path.join(unpackedDir, "locales");
if (fs.existsSync(localesDir)) {
  for (const f of fs.readdirSync(localesDir)) {
    if (f !== "en-US.pak") {
      const fp = path.join(localesDir, f);
      const size = fs.statSync(fp).size;
      fs.unlinkSync(fp);
      console.log(`  removed locales/${f} (${(size / 1024).toFixed(0)} KB)`);
      removed++;
    }
  }
}

console.log(`\nCleanup done – removed ${removed} files.`);
