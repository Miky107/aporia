/** CRC-32 (IEEE 802.3, the polynomial ZIP uses), table-driven. Start with 0; results are unsigned 32-bit integers. */

const POLYNOMIAL = 0xedb88320;

function buildTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let bit = 0; bit < 8; bit += 1)
      value = (value & 1) === 0 ? value >>> 1 : POLYNOMIAL ^ (value >>> 1);
    table[n] = value >>> 0;
  }
  return table;
}

const TABLE = buildTable();

export function crc32Update(crc: number, bytes: Uint8Array): number {
  let value = (crc ^ 0xffffffff) >>> 0;
  for (const byte of bytes) value = (TABLE[(value ^ byte) & 0xff] ?? 0) ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}
