const modulus = 1000003;

function next(state) {
  return (25173 * state + 13849) % 65521;
}

export function integerMix(size, seed) {
  let sum = 0;
  let even = seed;
  for (let pair = 0; pair < Math.floor(size / 2); pair += 1) {
    const odd = next(even);
    even = (26338 * even + 63006) % 65521;
    sum += odd % 997 + even % 997;
  }
  if (size % 2 !== 0) {
    sum += next(even) % 997;
  }
  return sum % modulus;
}

export function fibonacci(size, seed) {
  let left = 0;
  let right = 1;
  for (let step = 0; step < size + seed % 2; step += 1) {
    [left, right] = [right, left + right];
  }
  return left;
}

const primes = [2];
let testedLimit = 2;

export function sieve(size, seed) {
  const limit = size + seed % 11;
  for (let candidate = testedLimit + 1; candidate <= limit; candidate += 1) {
    let isPrime = true;
    for (const divisor of primes) {
      if (divisor * divisor > candidate) {
        break;
      }
      if (candidate % divisor === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) {
      primes.push(candidate);
    }
  }
  testedLimit = Math.max(testedLimit, limit);
  let count = 0;
  while (count < primes.length && primes[count] <= limit) {
    count += 1;
  }
  return count;
}

export function mandelbrot(size, seed) {
  const unit = 3 / size;
  const abscissas = Array.from({ length: size }, (_, col) => col * unit - 2 + seed % 11 * 0.0003);
  const ordinates = Array.from({ length: size }, (_, row) => row * unit - 1.5);
  let total = 0;
  for (const cx of abscissas) {
    for (const cy of ordinates) {
      let re = 0;
      let im = 0;
      for (let step = 0; step < 40; step += 1) {
        const realSquare = re ** 2;
        const imaginarySquare = im ** 2;
        if (realSquare + imaginarySquare > 4) {
          break;
        }
        const cross = re * im;
        re = realSquare - imaginarySquare + cx;
        im = cross + cross + cy;
        total += 1;
      }
    }
  }
  return total;
}

export function matrixMultiply(size, seed) {
  let total = 100000 * size * size;
  for (let inner = 0; inner < size; inner += 1) {
    for (let row = 0; row < size; row += 1) {
      const lhs = ((size * row + inner) * 7 + 3 * seed) % 17 - 8;
      for (let col = 0; col < size; col += 1) {
        const rhs = ((size * inner + col) * 11 + 5 * seed) % 19 - 9;
        total += lhs * rhs * (1 + (row + col) % 7);
      }
    }
  }
  return total % modulus;
}

export function insertionSort(size, seed) {
  let state = seed;
  const ordered = Array.from({ length: size }, () => {
    state = next(state);
    return state;
  }).sort((left, right) => left - right);
  return ordered.reduce((total, value, index) => total + value * (1 + index % 97), 0) % modulus;
}

export function stringBuild(size, seed) {
  let value = size * 8;
  for (let start = 0; start < size; start += 128) {
    const count = 8 * Math.min(128, size - start);
    for (let offset = 0; offset < count; offset += 31) {
      const chunk = Math.floor(offset / 8) + start;
      const letter = ((chunk + seed) % 3 + offset % 8) % 8;
      value += [11, 23, 7, 7, 7, 7, 7, 7][letter];
    }
  }
  return value;
}

export function closureCall(size, seed) {
  let sum = 0;
  for (let step = 0; step < size * 16; step += 1) {
    const offset = (seed + 13 * Math.floor(step / 16)) % 1009;
    sum = (sum + (offset + sum % 491 + step % 16) % 1009) % modulus;
  }
  return sum;
}

export function recordAllocation(size, seed) {
  let state = seed;
  let sum = 0;
  for (let index = 0; index < size; index += 1) {
    state = next(state);
    const first = state % 97;
    const second = (state + seed) % 131;
    if (index + 64 < size) {
      sum += first * 3 + second;
    } else {
      sum += first * (index % 64 + 1) + second * 5;
    }
  }
  return sum % modulus;
}

export function binarySearch(size, seed) {
  let state = seed;
  let sum = 0;
  const origin = seed % 13;
  for (let index = 0; index < size; index += 1) {
    state = next(state);
    const indexOfLowerBound = Math.ceil((state % 13000 - origin) / 3);
    sum += Math.max(0, Math.min(4096, indexOfLowerBound));
  }
  return sum % modulus;
}
