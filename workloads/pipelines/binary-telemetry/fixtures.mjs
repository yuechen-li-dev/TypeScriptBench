const files = new Map();
const decoded = new Map();

export function fixture(rows) {
  if (files.has(rows)) return files.get(rows);
  const frames = [];
  let state = 732193;
  for (let row = 0; row < rows; row++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const length = row % 67 === 2 ? 4 : 8 + (state >>> 21) % 5;
    const frame = Buffer.alloc(2 + length);
    frame.writeUInt16LE(length);
    if (length >= 8) {
      frame[2] = row % 47 === 7 ? 255 : (state >>> 8) % 32;
      frame[3] = row % 61 === 8 ? 4 : state % 4;
      frame.writeInt32LE(row % 257 === 0 ? -2147483648 : state | 0, 4);
      frame.writeUInt16LE((state >>> 16) % 65536, 8);
      frame.fill(0xa5, 10);
    }
    if (row === rows - 1 && rows === 2) {
      frames.push(frame.subarray(0, 1));
    } else if (row === rows - 1 && rows % 4 === 0) {
      frames.push(frame.subarray(0, frame.length - 1));
    } else {
      frames.push(frame);
    }
  }
  const file = Buffer.concat(frames);
  files.set(rows, file);
  return file;
}

function decode(rows) {
  if (decoded.has(rows)) return decoded.get(rows);
  let remainder = fixture(rows);
  const records = [];
  let rejected = 0;
  let truncated = 0;
  while (remainder.length > 0) {
    if (remainder.length < 2) {
      truncated++;
      break;
    }
    const length = remainder.readUInt16LE();
    if (remainder.length < length + 2) {
      truncated++;
      break;
    }
    const payload = remainder.subarray(2, length + 2);
    remainder = remainder.subarray(length + 2);
    if (payload.length < 8 || payload[0] >= 32 || payload[1] >= 4) {
      rejected++;
    } else {
      records.push({ sensor: payload[0], active: Boolean(payload[1] & 1),
        value: payload.readInt32LE(2), sequence: payload.readUInt16LE(6) });
    }
  }
  const result = { records, rejected, truncated };
  decoded.set(rows, result);
  return result;
}

export function expected(rows, seed) {
  const { records, rejected, truncated } = decode(rows);
  if (records.length + rejected + truncated !== rows) return 1_000_003;
  const sensors = new Map();
  const bands = new Map();
  let filtered = 0;
  let checksum = 0;
  for (const { sensor, active, value, sequence } of records) {
    if (!active) {
      filtered++;
      continue;
    }
    const residue = value - Math.floor(value / 8191) * 8191;
    const band = (residue + sequence + seed) % 32;
    sensors.set(sensor, (sensors.get(sensor) ?? 0) + 1);
    bands.set(band, (bands.get(band) ?? 0) + 1);
    checksum = (checksum + (residue + 1) * (sensor + 1)) % 1_000_003;
  }
  const buckets = map => Array.from({length: 32}, (_, key) => map.get(key) ?? 0);
  const fields = [...buckets(sensors), ...buckets(bands), records.length, rejected, truncated, filtered, checksum];
  return fields.reduce((digest, field) => (digest * 131 + field) % 1_000_003, 17);
}
