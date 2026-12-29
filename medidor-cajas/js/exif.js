/** Focal length in 35 mm terms from a JPEG's EXIF data, or null. */
export function focal35(buf) {
  try {
    const v = new DataView(buf); if (v.getUint16(0) !== 0xffd8) return null;
    for (let o = 2; o < v.byteLength - 10 && v.getUint8(o) === 0xff && v.getUint8(o + 1) !== 0xda; o += 2 + v.getUint16(o + 2)) {
      if (v.getUint16(o) !== 0xffe1 || v.getUint32(o + 4) !== 0x45786966) continue;
      const t = o + 10, le = v.getUint16(t) === 0x4949, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
      const find = (ifd, tag) => { for (let i = 0, n = u16(ifd); i < n; i++) if (u16(ifd + 2 + i * 12) === tag) return ifd + 10 + i * 12; return 0; };
      const sub = find(t + u32(t + 4), 0x8769), f = sub && find(t + u32(sub), 0xa405), mm = f ? u16(f) : 0;
      return mm >= 10 && mm <= 300 ? mm : null;
    }
  } catch { /* truncated or malformed: use the default */ }
  return null;
}
