export type CopelandProfile = "Copeland";

type Operation = (value: int) => int;

function MakeOperation(base: int): Operation {
  return capture { base } (value: int) => (value + base) % 1009;
}

export function Run(size: int, seed: int): int {
  let digest: int = 0;
  for (let group: int = 0; group < size; group = group + 1) {
    const operation: Operation = MakeOperation((seed + group * 13) % 1009);
    for (let input: int = 0; input < 16; input = input + 1) {
      digest = (digest + operation(digest % 491 + input)) % 1000003;
    }
  }
  return digest;
}
