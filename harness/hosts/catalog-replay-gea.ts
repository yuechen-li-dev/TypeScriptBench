import { promises } from "node:fs";

async function StartCatalogReplay(): Promise<void> {
  const raw = await promises.readFile(process.argv[5]);
  const input: number[] = new Array<number>(raw.length);
  for (let index: number = 0; index < raw.length; index = index + 1) {
    input[index] = raw.readUInt8(index);
  }
  ReplayCatalogBatches(input);
}

void StartCatalogReplay();
