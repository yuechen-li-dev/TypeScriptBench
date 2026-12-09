declare const process: { argv: string[] };
declare function require(name: string): {
  readFileSync(path: string, encoding: string): string;
  readFileSync(path: string): { length: number; readUInt8(offset: number): number };
};
