const fs = require('fs');
const path = require('path');

exports.default = async function (context) {
  const appOutDir = context.appOutDir;
  console.log('[afterPack] Optimizing binary footprint in:', appOutDir);

  // Non-essential files that inflate installer size
  // NOTE: dxcompiler.dll, dxil.dll, and d3dcompiler_47.dll are kept — required for Direct3D GPU rasterization on Windows
  const filesToRemove = [
    'LICENSES.chromium.html',
    'vk_swiftshader.dll',
    'vk_swiftshader_icd.json',
    'vulkan-1.dll',               // optional – not needed on most systems
    'chrome_200_percent.pak',     // only needed on HiDPI, falls back to 100%
    'dxcompiler.dll',             // WebGPU shader compiler (25.6MB) - not needed
    'dxil.dll',                   // WebGPU IL validator (1.5MB) - not needed
  ];

  for (const file of filesToRemove) {
    const fullPath = path.join(appOutDir, file);
    if (fs.existsSync(fullPath)) {
      try {
        const stats = fs.statSync(fullPath);
        fs.unlinkSync(fullPath);
        console.log(`[afterPack] Removed ${file} (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`);
      } catch (err) {
        console.warn(`[afterPack] Could not remove ${file}:`, err.message);
      }
    }
  }

  // Remove unused locale packs from win-unpacked/locales except en-US
  const localesDir = path.join(appOutDir, 'locales');
  if (fs.existsSync(localesDir)) {
    try {
      const locales = fs.readdirSync(localesDir);
      for (const loc of locales) {
        if (!loc.startsWith('en-') && !loc.startsWith('en.') && loc !== 'en-US.pak') {
          try {
            fs.unlinkSync(path.join(localesDir, loc));
          } catch (_) {}
        }
      }
      console.log('[afterPack] Pruned unused locales');
    } catch (_) {}
  }
};
