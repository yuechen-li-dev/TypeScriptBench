interface TransformBatch {
  width: number;
  reversal: number[];
  twiddle: number[];
  samples: number[];
  valid: boolean;
}

function ReadU24(input: number[], offset: number): number {
  return input[offset] + 256 * input[offset + 1] + 65536 * input[offset + 2];
}

function ReadCoefficient(input: number[], offset: number): number {
  const low: number = ReadU24(input, offset);
  let high: number = ReadU24(input, offset + 3);
  if (high >= 8388608) { high = high - 16777216; }
  return (high * 16777216.0 + low) / 70368744177664.0;
}

function Parse(input: number[], width: number): TransformBatch {
  const twiddleBytes: number = width * 6;
  const sampleCount: number = width * 2 * 256;
  if (width < 1 || width > 1024 || (width & (width - 1)) !== 0 || input.length !== twiddleBytes + sampleCount) {
    return { width: 0, reversal: new Array<number>(0).fill(0), twiddle: new Array<number>(0).fill(0), samples: new Array<number>(1).fill(0), valid: false };
  }
  const reversal: number[] = new Array<number>(width).fill(0);
  const coefficientCount: number = (width >> 1) * 2;
  const twiddle: number[] = new Array<number>(coefficientCount).fill(0);
  for (let index: number = 0; index < coefficientCount; index = index + 1) {
    twiddle[index] = ReadCoefficient(input, index * 6);
  }
  for (let index: number = 0; index < width; index = index + 1) {
    let bits: number = index;
    let reversed: number = 0;
    for (let remaining: number = width; remaining > 1; remaining = remaining >> 1) {
      reversed = (reversed << 1) | (bits & 1);
      bits = bits >> 1;
    }
    reversal[index] = reversed;
  }
  const samples: number[] = new Array<number>(1 + sampleCount).fill(0);
  for (let index: number = 0; index < sampleCount; index = index + 1) {
    samples[index + 1] = (input[twiddleBytes + index] - 128) * 0.0625;
  }
  return { width: width, reversal: reversal, twiddle: twiddle, samples: samples, valid: true };
}

function Rollup(batch: TransformBatch, seed: number): number[] {
  const samples: number[] = batch.samples;
  if (!batch.valid) { samples[0] = -1.0; return samples; }
  samples[0] = seed;
  const width: number = batch.width;
  for (let transform: number = 0; transform < 256; transform = transform + 1) {
    const base: number = 1 + transform * width * 2;
    for (let index: number = 0; index < width; index = index + 1) {
      const other: number = batch.reversal[index];
      if (other > index) {
        const left: number = base + 2 * index;
        const right: number = base + 2 * other;
        const real: number = samples[left];
        const imaginary: number = samples[left + 1];
        samples[left] = samples[right];
        samples[left + 1] = samples[right + 1];
        samples[right] = real;
        samples[right + 1] = imaginary;
      }
    }
    for (let length: number = 2; length <= width; length = length * 2) {
      const half: number = length >> 1;
      const stride: number = width / length;
      for (let block: number = 0; block < width; block = block + length) {
        for (let index: number = 0; index < half; index = index + 1) {
          const left: number = base + 2 * (block + index);
          const right: number = left + length;
          const coefficient: number = 2 * index * stride;
          const wr: number = batch.twiddle[coefficient];
          const wi: number = batch.twiddle[coefficient + 1];
          const rr: number = samples[right];
          const ri: number = samples[right + 1];
          const real: number = wr * rr - wi * ri;
          const imaginary: number = wr * ri + wi * rr;
          const lr: number = samples[left];
          const li: number = samples[left + 1];
          samples[left] = lr + real;
          samples[left + 1] = li + imaginary;
          samples[right] = lr - real;
          samples[right + 1] = li - imaginary;
        }
      }
    }
  }
  return samples;
}

function Rank(samples: number[]): number {
  if (samples[0] < 0.0) { return 1000003; }
  let digest: number = (17 * 131 + Math.floor(samples[0])) % 1000003;
  for (let index: number = 1; index < samples.length; index = index + 1) {
    const value: number = Math.floor(samples[index] * 64.0 + 0.5);
    digest = (digest * 131 + value + 4194304) % 1000003;
  }
  return digest;
}
