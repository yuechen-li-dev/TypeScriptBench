export type CopelandProfile = "Copeland";

record TransformBatch {
  width: int;
  reversal: MutableArray<int>;
  twiddle: MutableArray<float>;
  samples: MutableArray<float>;
  valid: boolean;
}

function ReadU24(input: int[], offset: int): int {
  return input[offset] + 256 * input[offset + 1] + 65536 * input[offset + 2];
}

function ReadCoefficient(input: int[], offset: int): float {
  const low: int = ReadU24(input, offset);
  let high: int = ReadU24(input, offset + 3);
  if (high >= 8388608) { high = high - 16777216; }
  return (Float.From(high) * 16777216.0 + Float.From(low)) / 70368744177664.0;
}

export function Parse(input: int[], width: int): TransformBatch {
  const twiddleBytes: int = width * 6;
  const sampleCount: int = width * 2 * 256;
  if (width < 1 || width > 1024 || (width & (width - 1)) != 0 || input.length != twiddleBytes + sampleCount) {
    return { width: 0, reversal: MutableArray<int>(0), twiddle: MutableArray<float>(0), samples: MutableArray<float>(1), valid: false };
  }
  const reversal: MutableArray<int> = MutableArray<int>(width);
  const coefficientCount: int = (width >> 1) * 2;
  const twiddle: MutableArray<float> = MutableArray<float>(coefficientCount);
  for (let index: int = 0; index < coefficientCount; index = index + 1) {
    twiddle[index] = ReadCoefficient(input, index * 6);
  }
  for (let index: int = 0; index < width; index = index + 1) {
    let bits: int = index;
    let reversed: int = 0;
    for (let remaining: int = width; remaining > 1; remaining = remaining >> 1) {
      reversed = (reversed << 1) | (bits & 1);
      bits = bits >> 1;
    }
    reversal[index] = reversed;
  }
  const samples: MutableArray<float> = MutableArray<float>(1 + sampleCount);
  for (let index: int = 0; index < sampleCount; index = index + 1) {
    samples[index + 1] = Float.From(input[twiddleBytes + index] - 128) * 0.0625;
  }
  return { width: width, reversal: reversal, twiddle: twiddle, samples: samples, valid: true };
}

export function Rollup(batch: TransformBatch, seed: int): MutableArray<float> {
  const samples: MutableArray<float> = batch.samples;
  if (!batch.valid) { samples[0] = -1.0; return samples; }
  samples[0] = Float.From(seed);
  const width: int = batch.width;
  for (let transform: int = 0; transform < 256; transform = transform + 1) {
    const base: int = 1 + transform * width * 2;
    for (let index: int = 0; index < width; index = index + 1) {
      const other: int = batch.reversal[index];
      if (other > index) {
        const left: int = base + 2 * index;
        const right: int = base + 2 * other;
        const real: float = samples[left];
        const imaginary: float = samples[left + 1];
        samples[left] = samples[right];
        samples[left + 1] = samples[right + 1];
        samples[right] = real;
        samples[right + 1] = imaginary;
      }
    }
    for (let length: int = 2; length <= width; length = length * 2) {
      const half: int = length >> 1;
      const stride: int = width / length;
      for (let block: int = 0; block < width; block = block + length) {
        for (let index: int = 0; index < half; index = index + 1) {
          const left: int = base + 2 * (block + index);
          const right: int = left + length;
          const coefficient: int = 2 * index * stride;
          const wr: float = batch.twiddle[coefficient];
          const wi: float = batch.twiddle[coefficient + 1];
          const rr: float = samples[right];
          const ri: float = samples[right + 1];
          const real: float = wr * rr - wi * ri;
          const imaginary: float = wr * ri + wi * rr;
          const lr: float = samples[left];
          const li: float = samples[left + 1];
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

export function Rank(samples: MutableArray<float>): int {
  if (samples[0] < 0.0) { return 1000003; }
  let digest: int = (17 * 131 + Int.Floor(samples[0])) % 1000003;
  for (let index: int = 1; index < samples.length; index = index + 1) {
    const value: int = Int.Floor(samples[index] * 64.0 + 0.5);
    digest = (digest * 131 + value + 4194304) % 1000003;
  }
  return digest;
}
