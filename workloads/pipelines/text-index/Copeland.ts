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
  for (let query: int = 0; query < 96; query = query + 1) {
    let pool: int = terms;
    if (query % 4 == 0 && terms > 12) {
      pool = 12;
    }
    const leftTerm: int = 1 + (seed + query * 17) % pool;
    let rightTerm: int = 1 + (seed * 3 + query * 31 + 5) % pool;
    if (query % 11 == 0) {
      rightTerm = leftTerm;
    }
    let left: int = heads[leftTerm];
    let right: int = heads[rightTerm];
    let hits: int = 0;
    let sum: int = 0;
    while (left != 0 && right != 0) {
      const a: int = documents[left];
      const b: int = documents[right];
      if (a == b) {
        hits = hits + 1;
        sum = (sum + a) % 1000003;
        left = links[left];
        right = links[right];
      } else if (a < b) {
        left = links[left];
      } else {
        right = links[right];
      }
    }
    results[3 + query * 2] = hits;
    results[4 + query * 2] = sum;
  }
  return results;
}

export function Rank(results: MutableArray<int>): int {
  if (results[0] < 0) {
    return 1000003;
  }
  let digest: int = 17;
  for (let index: int = 0; index < results.length; index = index + 1) {
    digest = (digest * 131 + results[index]) % 1000003;
  }
  return digest;
}
