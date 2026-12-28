// Writes and reads zip files. What is read comes from somebody else, so everything unusual is refused.
import { deflateRawSync, inflateRawSync } from 'node:zlib';

export const MAX = { file: 100e6, entries: 10000, unpacked: 400e6, path: 180 }; // whole conversations are large
const BINARY = /\.(png|jpe?g|gif|webp|pdf)$/;
export const TYPES = /\.(html|css|js|json|jsonl|md|txt|csv|png|jpe?g|gif|webp|pdf)$/;
export const isBinary = (name) => BINARY.test(name);
const JUNK = /(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/; // what computers add by themselves

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c >>> 0; });
const crc32 = (data) => { let c = ~0; for (const byte of data) c = TABLE[(c ^ byte) & 255] ^ (c >>> 8); return ~c >>> 0; };
const quote = (name) => JSON.stringify(name.length > 100 ? `${name.slice(0, 100)}…` : name);

/** Where a brief and maps are in a zip with everything. What fits in a zip of one version has to fit there too, so this does not count for the length. */
const DEEPER = /(^|\/)unmaze\/[^/]{1,50}\/(now|\d{3,8}-[^/]{1,50}|walks\/[^/]{1,50})\//;

/** Why a path cannot be used, or null. Names also end up in commands and on Windows, so they are plain. */
export function wrong(path) {
  if (/^([\\/]|[a-z]:)/i.test(path) || path.split(/[\\/]/).includes('..')) return 'points outside its folder';
  if (path.replace(DEEPER, '$1unmaze/').length > MAX.path) return 'is too long';
  const parts = path.replace(/\/$/, '').split('/');
  if (parts.some((p) => !/^[\p{L}\p{N}_][\p{L}\p{M}\p{N} ._+,()-]*$/u.test(p) || /[. ]$/.test(p) || /^(con|prn|aux|nul|(com|lpt)[\d¹²³])(\.|$)/i.test(p))) return 'has a name that does not work on every computer. Use letters, digits, spaces and - _ .';
  return null;
}

/** files: [path, text or bytes] pairs. */
export function writeZip(files) {
  if (files.length > 65535) throw new Error(`these are too many files for one zip (${files.length})`);
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [], list = [];
  let at = 0;
  for (const [path, content] of files) {
    const name = Buffer.from(path), data = Buffer.from(content), packed = deflateRawSync(data, { level: 9 });
    const same = Buffer.alloc(26); // what both headers say
    [20, 0x800, 8, time, date].forEach((v, i) => same.writeUInt16LE(v, i * 2));
    [crc32(data), packed.length, data.length].forEach((v, i) => same.writeUInt32LE(v, 10 + i * 4));
    same.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04'), same, name, packed]);
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE((0o100644 << 16) >>> 0, 6);
    rest.writeUInt32LE(at, 10);
    list.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 3]), same, rest, name);
    parts.push(local);
    at += local.length;
  }
  const central = Buffer.concat(list), end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  for (const i of [8, 10]) end.writeUInt16LE(files.length, i);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, central, end]);
}

/** The files in a zip, by path, as text, or as bytes for a picture. Throws a sentence for the user when anything is not as it should be. */
export function readZip(zip) {
  try { return read(zip); } catch (err) {
    if (err.plain) throw err;
    throw new Error('this zip is damaged or not a zip. Ask for it again');
  }
}

function read(zip) {
  const refuse = (why) => { throw Object.assign(new Error(why), { plain: true }); };
  if (zip.length > MAX.file) refuse('this zip is too large for a shared map');
  const end = zip.lastIndexOf('PK\x05\x06', -22, 'latin1');
  if (end < 0) refuse('this is not a zip, or only a part of one');
  const count = zip.readUInt16LE(end + 10);
  if (count > MAX.entries) refuse(`this zip holds too many files for a shared map (${count})`);
  const files = new Map(), seen = new Set();
  let at = zip.readUInt32LE(end + 16), total = 0;
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) refuse('this zip is damaged. Ask for it again');
    const [flags, method] = [zip.readUInt16LE(at + 8), zip.readUInt16LE(at + 10)];
    const [crc, packed, size] = [16, 20, 24].map((o) => zip.readUInt32LE(at + o));
    const [nameLength, extra, comment] = [28, 30, 32].map((o) => zip.readUInt16LE(at + o));
    const kind = (zip.readUInt32LE(at + 38) >>> 16) & 0o170000;
    const local = zip.readUInt32LE(at + 42);
    const bytes = zip.subarray(at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extra + comment;
    const name = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const isJunk = JUNK.test(name);
    const problem = wrong(isJunk ? name.replace(/(^|\/)\./g, '$1') : name);
    if (problem) refuse(`${quote(name)} ${problem}`);
    if (![0, 0o100000, 0o040000].includes(kind)) refuse(`${quote(name)} is a link to another place, not a file`);
    const key = name.normalize('NFC').toLowerCase();
    if (seen.has(key)) refuse(`${quote(name)} is in it twice, or differs from another name only in capitals`);
    seen.add(key);
    if (isJunk || name.endsWith('/')) continue;
    if (!TYPES.test(name)) refuse(`${quote(name)} is a type of file that does not belong in a shared map`);
    if (flags & 1) refuse('this zip has a password. Ask for one without');
    if (method !== 0 && method !== 8) refuse(`${quote(name)} is packed in a way this tool does not read`);
    total += size;
    if (total > MAX.unpacked) refuse('this zip becomes too large when unpacked');
    if (zip.readUInt32LE(local) !== 0x04034b50) refuse('this zip is damaged. Ask for it again');
    const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (from + packed > zip.length || !zip.subarray(local + 30, local + 30 + nameLength).equals(bytes)) refuse('this zip is damaged. Ask for it again');
    const raw = zip.subarray(from, from + packed);
    // Never more than it says it is, whatever it unpacks to.
    const data = method ? inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) }) : raw;
    if (data.length !== size || crc32(data) !== crc) refuse(`${quote(name)} is damaged. Ask for the zip again`);
    files.set(name, isBinary(name) ? Buffer.from(data) : new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data));
  }
  return files;
}
