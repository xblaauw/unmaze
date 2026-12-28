// Writes a PDF in which every page is one JPEG. That is all a PDF needs to hold pictures as they are.

/** The width and height that a JPEG says it has, or null when it is not one. */
export function sizeOf(jpeg) {
  if (jpeg.length < 4 || jpeg.readUInt16BE(0) !== 0xffd8) return null;
  for (let at = 2; at + 9 < jpeg.length && jpeg[at] === 0xff;) {
    const kind = jpeg[at + 1];
    if (kind >= 0xc0 && kind <= 0xc2) return jpeg[at + 9] === 3 ? { width: jpeg.readUInt16BE(at + 7), height: jpeg.readUInt16BE(at + 5) } : null;
    at += 2 + jpeg.readUInt16BE(at + 2);
  }
  return null;
}

/** `width` is that of a page, in points. */
export function writePdf(jpegs, { title = '', lang = 'en', width = 540 } = {}) {
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')], at = [];
  let length = parts[0].length;
  const add = (...bytes) => { for (const b of bytes) { const x = Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1'); parts.push(x); length += x.length; } };
  const object = (dict, stream) => { at.push(length); add(`${at.length} 0 obj\n${dict}\n`, ...(stream ? ['stream\n', stream, '\nendstream\n'] : []), 'endobj\n'); };
  const text = `<feff${Buffer.from(title, 'utf16le').swap16().toString('hex')}>`;
  object(`<</Type/Catalog/Pages 2 0 R/Lang(${lang.replace(/[^\w-]/g, '')})/ViewerPreferences<</DisplayDocTitle true>>>>`);
  object(`<</Type/Pages/Count ${jpegs.length}/Kids[${jpegs.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}]>>`);
  object(`<</Title${text}/Producer(Unmaze)>>`);
  jpegs.forEach((jpeg, i) => {
    const size = sizeOf(jpeg), height = Math.round(width * size.height / size.width), show = Buffer.from(`q ${width} 0 0 ${height} 0 0 cm /P Do Q`);
    object(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${height}]/Resources<</XObject<</P ${6 + i * 3} 0 R>>>>/Contents ${5 + i * 3} 0 R>>`);
    object(`<</Length ${show.length}>>`, show);
    object(`<</Type/XObject/Subtype/Image/Width ${size.width}/Height ${size.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>`, jpeg);
  });
  const start = length;
  add(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${at.length + 1}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  return Buffer.concat(parts);
}
