// Packs Tabler Icons into the one file the skill ships. Only needed to take a newer release:
//   npm pack @tabler/icons@<version>, unpack it, then: node tools/pack-icons.mjs <unpacked>/package
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

const from = process.argv[2];
const to = fileURLToPath(new URL('../skills/unmaze/scripts/icons/', import.meta.url));
const read = (name) => readFileSync(join(from, name), 'utf8');
const meta = JSON.parse(read('icons.json'));
const nodes = JSON.parse(read('tabler-nodes-outline.json'));

// Left out: old names of icons that have a new one (no metadata), logos of companies, and drawings that need more than lines and dots.
const plain = ([tag, a]) => tag === 'path' && /^M[\d\sa-z.,-]+$/i.test(a.d) && Object.keys(a).every((k) => k === 'd' || (k === 'fill' && a.fill === 'currentColor'));
const names = Object.keys(nodes).filter((n) => /^[a-z0-9-]+$/.test(n) && meta[n] && meta[n].category !== 'Brand' && !n.startsWith('brand-') && nodes[n].every(plain));
const paths = (n, filled) => nodes[n].filter(([, a]) => !!a.fill === filled).map(([, a]) => a.d).join('');
const lines = names.map((n) => [n, meta[n].tags.map((t) => String(t).toLowerCase().trim().replace(/\s+/g, '-')).join(' '), paths(n, false), paths(n, true)].join('\t'));
const text = Buffer.from(lines.join('\n'));

mkdirSync(to, { recursive: true });
writeFileSync(join(to, 'tabler-outline.br'), brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: text.length } }));
writeFileSync(join(to, 'LICENSE'), `tabler-outline.br holds names, tags and lines from Tabler Icons ${JSON.parse(read('package.json')).version}, https://tabler.io/icons\n\n${read('LICENSE')}`);
console.log(`${names.length} icons`);
