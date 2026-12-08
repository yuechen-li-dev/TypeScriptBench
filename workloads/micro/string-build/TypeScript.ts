function BuildDigest(start: number, end: number, seed: number): number {
  let text: string = "";
  for (let index: number = start; index < end; index = index + 1) {
    const variant: number = (index + seed) % 3;
    if (variant === 0) {
      text = text + "abcdefgh";
    } else if (variant === 1) {
      text = text + "bcdefgha";
    } else {
      text = text + "cdefghab";
    }
  }

  let digest: number = text.length;
  for (let index: number = 0; index < text.length; index = index + 31) {
    const character: string = text.slice(index, index + 1);
    if (character === "a") {
      digest = digest + 11;
    } else if (character === "b") {
      digest = digest + 23;
    } else {
      digest = digest + 7;
    }
  }
  return digest;
}

function Run(size: number, seed: number): number {
  let digest: number = 0;
  for (let start: number = 0; start < size; start = start + 128) {
    let end: number = start + 128;
    if (end > size) {
      end = size;
    }
    digest = digest + BuildDigest(start, end, seed);
  }
  return digest;
}
