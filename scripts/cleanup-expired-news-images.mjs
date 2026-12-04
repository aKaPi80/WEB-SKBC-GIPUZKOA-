import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, unlinkSync } from 'node:fs';
import { basename } from 'node:path';
import { parseContent } from './admin-publication.mjs';

process.env.TZ = 'Europe/Madrid';
const content = parseContent(readFileSync('content.js', 'utf8'));
const now = Date.now();
const candidates = new Set();

function isExpired(item) {
  const expiry = item?.expiresAt;
  return typeof expiry === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(expiry)
    && Date.parse(expiry) <= now;
}

const sources = [
  { items: content.settings?.news || [], image: 'image', expiry: 'expiresAt' },
  { items: content.settings?.events || [], image: 'newsImage', expiry: 'newsExpiresAt' }
];
for (const { items, image, expiry } of sources) {
  for (const item of items) {
    if (!isExpired({ expiresAt: item?.[expiry] })) continue;
    const path = item[image];
    if (!/^assets\/uploads\/\d+-[a-z0-9-]+\.(?:png|jpe?g|webp|gif)$/i.test(path || '')) continue;
    candidates.add(path);
    // Only ignore the image field of expired news. All other references protect the file.
    delete item[image];
  }
}

const references = JSON.stringify(content).toLowerCase();
for (const path of candidates) {
  const filename = basename(path);
  if (!existsSync(path) || !lstatSync(path).isFile() || references.includes(filename.toLowerCase())) continue;
  const tracked = spawnSync('git', ['ls-files', '--error-unmatch', '--', path], { stdio: 'ignore' });
  if (tracked.status !== 0) continue;
  const used = spawnSync('git', [
    'grep', '-qiIF', '-e', filename, '--', '.', ':(exclude)content.js'
  ], { stdio: 'ignore' });
  if (used.status === 0) continue;
  if (used.status !== 1) throw new Error('No se pudieron comprobar las referencias de ' + path);
  console.log((process.argv.includes('--apply') ? 'Retirada: ' : 'Candidata: ') + path);
  if (process.argv.includes('--apply')) unlinkSync(path);
}
