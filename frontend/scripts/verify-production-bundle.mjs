import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const envText = await readFile(join(process.cwd(), '.env.production'), 'utf8');
const configured = envText.match(/^VITE_API_BASE_URL\s*=\s*(.+)\s*$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '');
if (!configured) throw new Error('Missing VITE_API_BASE_URL in .env.production');
const parsed = new URL(configured);
if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Production API URL is not HTTP(S).');
const expectedOrigin = parsed.origin;
const files = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (/\.(html|js|css)$/i.test(entry.name)) files.push(file);
  }
}

await walk(dist);
const contents = (await Promise.all(files.map((file) => readFile(file, 'utf8')))).join('\n');

if (!contents.includes(expectedOrigin)) {
  throw new Error(`Production bundle does not contain ${expectedOrigin}`);
}
if (/fetch\(\s*["'`]\/api\/v1/i.test(contents)) {
  throw new Error('Production bundle contains a relative fetch(/api/v1...) endpoint.');
}
if (/crypto\.randomUUID\s*\(\)/i.test(contents)) {
  throw new Error('Production bundle contains an unguarded direct crypto.randomUUID() call.');
}
console.log(`Verified ${files.length} production assets use ${expectedOrigin} with centralized absolute API URLs.`);
