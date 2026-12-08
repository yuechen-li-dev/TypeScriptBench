export type CopelandProfile = "Copeland";

function BuildDigest(start: int, end: int, seed: int): int {
  let text: string = "";
  for (let index: int = start; index < end; index = index + 1) {
    const variant: int = (index + seed) % 3;
    if (variant == 0) {
      text = text + "abcdefgh";
    } else if (variant == 1) {
      text = text + "bcdefgha";
    } else {
      text = text + "cdefghab";
    }
  }

  let digest: int = text.length;
  for (let index: int = 0; index < text.length; index = index + 31) {
    const character: string = String.Slice(text, index, index + 1);
    if (character == "a") {
      digest = digest + 11;
    } else if (character == "b") {
      digest = digest + 23;
    } else {
      digest = digest + 7;
    }
  }
  return digest;
}

export function Run(size: int, seed: int): int {
  let digest: int = 0;
  for (let start: int = 0; start < size; start = start + 128) {
    let end: int = start + 128;
    if (end > size) {
      end = size;
    }
    digest = digest + BuildDigest(start, end, seed);
  }
  return digest;
}
