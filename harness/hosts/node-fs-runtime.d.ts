declare module "node:fs" {
  export function readFileSync(path: string): { length: number; readUInt8(offset: number): number };
}
