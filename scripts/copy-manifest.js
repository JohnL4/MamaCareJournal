const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'apps-script', 'appsscript.json');
const destDir = path.join(root, 'dist');
const dest = path.join(destDir, 'appsscript.json');

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}
fs.copyFileSync(src, dest);
