type Operation = (value: number) => number;

function MakeOperation(base: number): Operation {
  return (value: number) => (value + base) % 1009;
}

function Run(size: number, seed: number): number {
  let digest: number = 0;
  for (let group: number = 0; group < size; group = group + 1) {
    const operation: Operation = MakeOperation((seed + group * 13) % 1009);
    for (let input: number = 0; input < 16; input = input + 1) {
      digest = (digest + operation(digest % 491 + input)) % 1000003;
    }
  }
  return digest;
}
