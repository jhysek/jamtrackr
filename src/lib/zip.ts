export interface ZipEntry { name: string; data: Uint8Array<ArrayBuffer> }

const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let bit = 0; bit < 8; bit++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i >>> 0;
});
const yieldToPage = () => new Promise<void>(resolve => setTimeout(resolve, 0));

/** ZIP STORE: WAVs need no extra codec. CRC work yields every MiB for cancellation. */
export async function zip(entries: ZipEntry[], signal?: AbortSignal,
  onProgress: (progress: number) => void = () => {}): Promise<Blob> {
  const check = () => { if (signal?.aborted) throw new DOMException('Export was cancelled.', 'AbortError'); };
  check();
  if (entries.length > 65535) throw new Error('Too many files for a ZIP archive.');
  const parts: BlobPart[] = [], directory: BlobPart[] = [];
  const encoder = new TextEncoder();
  const total = entries.reduce((sum, entry) => sum + entry.data.byteLength, 0);
  let offset = 0, directorySize = 0, processed = 0;
  for (const entry of entries) {
    check();
    const name = encoder.encode(entry.name);
    if (name.length > 65535 || offset + entry.data.length > 0xffffffff) throw new Error('ZIP archive is too large.');
    let crc = 0xffffffff;
    for (let start = 0; start < entry.data.length; start += 1024 * 1024) {
      const end = Math.min(entry.data.length, start + 1024 * 1024);
      for (let i = start; i < end; i++) crc = crcTable[(crc ^ entry.data[i]) & 255] ^ (crc >>> 8);
      processed += end - start; onProgress(total ? processed / total : 1);
      await yieldToPage(); check();
    }
    crc = (crc ^ 0xffffffff) >>> 0;
    const header = new ArrayBuffer(30), local = new DataView(header);
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true); local.setUint16(12, 33, true); // UTF-8; 1980-01-01.
    local.setUint32(14, crc, true); local.setUint32(18, entry.data.length, true);
    local.setUint32(22, entry.data.length, true); local.setUint16(26, name.length, true);
    parts.push(header, name, entry.data);
    const record = new ArrayBuffer(46), central = new DataView(record);
    central.setUint32(0, 0x02014b50, true); central.setUint16(4, 20, true); central.setUint16(6, 20, true);
    central.setUint16(8, 0x800, true); central.setUint16(14, 33, true);
    central.setUint32(16, crc, true); central.setUint32(20, entry.data.length, true);
    central.setUint32(24, entry.data.length, true); central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    directory.push(record, name); directorySize += 46 + name.length;
    offset += 30 + name.length + entry.data.length;
  }
  if (offset + directorySize + 22 > 0xffffffff) throw new Error('ZIP archive is too large.');
  const footer = new ArrayBuffer(22), end = new DataView(footer);
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true); end.setUint32(12, directorySize, true); end.setUint32(16, offset, true);
  check(); onProgress(1);
  return new Blob([...parts, ...directory, footer], { type: 'application/zip' });
}
