import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
const files = [
  'index.html',
  'privacy.html',
  'terms.html',
  'manifest.webmanifest',
  'sw.js',
  'favicon.ico',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'CNAME',
  '.nojekyll',
  '.well-known/assetlinks.json',
  'lib/economics.js',
  'lib/backup-schema.js',
  'lib/tester-lab.js',
  'lib/flagship.css'
];

fs.rmSync(dist, { recursive: true, force: true });
for (const rel of files) {
  const src = path.join(root, rel);
  if (!fs.existsSync(src)) throw new Error('missing production file ' + rel);
  const dest = path.join(dist, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}
console.log('web dist ready: ' + files.length + ' files');
