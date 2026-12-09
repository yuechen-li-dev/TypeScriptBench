export type CopelandProfile = "Copeland";

export function Parse(input: string, rows: int): MutableArray<int> {
  const tokens: MutableArray<int> = MutableArray<int>(input.length + 4);
  const keys: MutableArray<string> = MutableArray<string>(4096, "");
  const ids: MutableArray<int> = MutableArray<int>(4096);
  let terms: int = 0;
  let document: int = 0;
  let written: int = 3;
  let offset: int = 0;
  while (offset < input.length) {
    let code: int = String.CodeAt(input, offset);
    if (code == 10) {
      tokens[written] = 0;
      written = written + 1;
      document = document + 1;
      offset = offset + 1;
      continue;
    }
    if (code < 97 || code > 122) {
      offset = offset + 1;
      continue;
    }
    const start: int = offset;
    let hash: int = 0;
    while (offset < input.length) {
      code = String.CodeAt(input, offset);
      if (code < 97 || code > 122) {
        break;
      }
      hash = (hash * 31 + code) % 4096;
      offset = offset + 1;
    }
    const word: string = String.Slice(input, start, offset);
    let slot: int = hash;
    while (ids[slot] != 0 && keys[slot] != word) {
      slot = (slot + 1) % 4096;
    }
    if (ids[slot] == 0) {
      if (terms == 4095) {
        tokens[0] = -1;
        return tokens;
      }
      terms = terms + 1;
      keys[slot] = word;
      ids[slot] = terms;
    }
    tokens[written] = ids[slot];
    written = written + 1;
  }
  if (input.length > 0 && String.CodeAt(input, input.length - 1) != 10) {
    tokens[written] = 0;
    written = written + 1;
    document = document + 1;
  }
  if (document != rows) {
    tokens[0] = -1;
    return tokens;
  }
  tokens[0] = terms;
  tokens[1] = written;
  tokens[2] = document;
  return tokens;
}

function BuildPostings(tokens: MutableArray<int>, heads: MutableArray<int>, links: MutableArray<int>, documents: MutableArray<int>): int {
  let document: int = tokens[2];
  let written: int = 0;
  for (let index: int = tokens[1] - 2; index >= 3; index = index - 1) {
    const term: int = tokens[index];
    if (term == 0) {
      document = document - 1;
      continue;
    }
    const first: int = heads[term];
    if (first != 0 && documents[first] == document) {
      continue;
    }
    written = written + 1;
    documents[written] = document;
    links[written] = first;
    heads[term] = written;
  }
  return written;
}

export function Rollup(tokens: MutableArray<int>, seed: int): MutableArray<int> {
  const results: MutableArray<int> = MutableArray<int>(195);
  const terms: int = tokens[0];
  results[0] = terms;
  if (terms < 0) {
    return results;
  }
  results[1] = tokens[2];
  if (terms == 0) {
    return results;
  }
  const heads: MutableArray<int> = MutableArray<int>(terms + 1);
  const links: MutableArray<int> = MutableArray<int>(tokens[1]);
  const documents: MutableArray<int> = MutableArray<int>(tokens[1]);
  results[2] = BuildPostings(tokens, heads, links, documents);
  QueryPostings(terms, seed, heads, links, documents, results);
  return results;
}
