const transformCount = 256;
const patternCount = 8;
const scale = 2 ** 46;
const cache = new Map();

function validWidth(width) {
  return width >= 1 && width <= 1024 && (width & (width - 1)) === 0;
}

function makeFixture(width) {
  const cosine = new Float64Array(width);
  const sine = new Float64Array(width);
  for (let index = 0; index < width; index++) {
    const angle = -2 * Math.PI * index / width;
    cosine[index] = Math.cos(angle);
    sine[index] = Math.sin(angle);
  }

  // Supply identical Q46 twiddles to every compiler without timing libm.
  const bytes = Buffer.alloc(width * 6 + transformCount * 2 * width);
  for (let index = 0; index < (width >> 1); index++) {
    const real = Math.round(cosine[index] * scale);
    const imaginary = Math.round(sine[index] * scale);
    bytes.writeUIntLE(real < 0 ? real + 2 ** 48 : real, 12 * index, 6);
    bytes.writeUIntLE(imaginary < 0 ? imaginary + 2 ** 48 : imaginary, 12 * index + 6, 6);
  }
  let state = 49171;
  const patterns = Array.from({ length: patternCount }, () => {
    const pattern = new Uint8Array(2 * width);
    for (let index = 0; index < pattern.length; index++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      pattern[index] = state >>> 24;
    }
    return pattern;
  });
  for (let transform = 0; transform < transformCount; transform++) {
    bytes.set(patterns[transform % patternCount], width * 6 + transform * 2 * width);
  }
  return { bytes, cosine, sine, patterns };
}

function data(width) {
  if (!cache.has(width)) cache.set(width, makeFixture(width));
  return cache.get(width);
}

function directTransform(pattern, cosine, sine) {
  const width = cosine.length;
  const bins = new Int32Array(2 * width);
  for (let bin = 0; bin < width; bin++) {
    let phase = 0;
    let real = 0;
    let imaginary = 0;
    for (let sample = 0; sample < width; sample++) {
      const x = (pattern[sample * 2] - 128) / 16;
      const y = (pattern[sample * 2 + 1] - 128) / 16;
      real += x * cosine[phase] - y * sine[phase];
      imaginary += x * sine[phase] + y * cosine[phase];
      phase += bin;
      if (phase >= width) phase -= width;
    }
    bins[2 * bin] = Math.floor(real * 64 + 0.5);
    bins[2 * bin + 1] = Math.floor(imaginary * 64 + 0.5);
  }
  return bins;
}

export function fixture(width) {
  if (!validWidth(width)) return Uint8Array.of(1, 0);
  return data(width).bytes;
}

export function expected(width, seed) {
  if (!validWidth(width)) return 1000003;
  const entry = data(width);
  entry.reference ??= entry.patterns.map(pattern => directTransform(pattern, entry.cosine, entry.sine));
  let digest = (17 * 131 + seed) % 1000003;
  for (let transform = 0; transform < transformCount; transform++) {
    for (const value of entry.reference[transform % patternCount]) {
      digest = (digest * 131 + value + 4194304) % 1000003;
    }
  }
  return digest;
}
