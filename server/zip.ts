// Writes and reads .zip files, so sharing a mod needs no extra tools.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

export function zip(files: Record<string, string | Uint8Array>, when = new Date()): Buffer {
  const parts: Buffer[] = [], index: Buffer[] = []; let at = 0;
  const time = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1, date = Math.max(0, when.getFullYear() - 1980) << 9 | when.getMonth() + 1 << 5 | when.getDate();
  for (const [name, body] of Object.entries(files)) {
    const raw = Buffer.from(body as Uint8Array), small = deflateRawSync(raw), n = Buffer.from(name, 'utf8'), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(time, 6); h.writeUInt16LE(date, 8); h.writeUInt32LE(crc32(raw), 10); h.writeUInt32LE(small.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(n.length, 22);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(0o100644 * 0x10000, 6); tail.writeUInt32LE(at, 10); // a normal, readable file made on Unix, which keeps accented names intact
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), h, n, small); index.push(Buffer.from('PK\x01\x02\x14\x03', 'latin1'), h, tail, n);
    at += 30 + n.length + small.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22), count = Object.keys(files).length;
  end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}

/** Reads a zip into memory. Sizes and names are checked, so a harmful file can't fill the disk or escape its folder. */
export function unzip(b: Buffer, most = 300e6): Record<string, Uint8Array> {
  const bad = (): never => { throw new Error('That zip file is damaged or is not a zip.'); }, out: Record<string, Uint8Array> = Object.create(null) as Record<string, Uint8Array>;
  let end = b.length - 22; while (end >= 0 && end > b.length - 65_600 && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0 || b.readUInt32LE(end) !== 0x06054b50) return bad();
  const count = b.readUInt16LE(end + 10); let at = b.readUInt32LE(end + 16), total = 0; if (count > 5000) throw new Error('That zip holds too many files.');
  for (let i = 0; i < count; i++) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== 0x02014b50) return bad();
    const flags = b.readUInt16LE(at + 8), how = b.readUInt16LE(at + 10), crc = b.readUInt32LE(at + 16), small = b.readUInt32LE(at + 20), size = b.readUInt32LE(at + 24), n = b.readUInt16LE(at + 28), start = b.readUInt32LE(at + 42), name = b.toString('utf8', at + 46, at + 46 + n);
    at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
    if (name.endsWith('/')) continue;
    if (flags & 1 || (how !== 0 && how !== 8)) throw new Error('That zip is locked or uses a format the editor cannot read.');
    if (name.includes('\\') || name.startsWith('/') || name.split('/').some(p => p === '..' || p === '')) return bad();
    if ((total += size) > most) throw new Error('That zip is too large.');
    if (start + 30 > b.length || b.readUInt32LE(start) !== 0x04034b50) return bad();
    const from = start + 30 + b.readUInt16LE(start + 26) + b.readUInt16LE(start + 28), raw = b.subarray(from, from + small); let body: Buffer;
    try { body = how ? inflateRawSync(raw, { maxOutputLength: Math.max(1, size) }) : Buffer.from(raw); } catch { return bad(); }
    if (body.length !== size || crc32(body) !== crc) return bad();
    out[name] = body;
  }
  return out;
}
