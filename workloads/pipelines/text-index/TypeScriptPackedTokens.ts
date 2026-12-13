function Parse(input: string, rows: number): number[] {
  const tokens: number[] = [];
  // Reserve the header for term count, token count, and document count.
  tokens.push(0);
  tokens.push(0);
  tokens.push(0);
  const keys: string[] = new Array<string>(4096).fill("");
  const ids: number[] = new Array<number>(4096).fill(0);
  let terms: number = 0;
  let document: number = 0;
  let offset: number = 0;
  while (offset < input.length) {
    let code: number = input.charCodeAt(offset);
    if (code === 10) {
      tokens.push(0);
      document = document + 1;
      offset = offset + 1;
      continue;
    }
    if (code < 97 || code > 122) {
      offset = offset + 1;
      continue;
    }
    const start: number = offset;
    let hash: number = 0;
    while (offset < input.length) {
      code = input.charCodeAt(offset);
      if (code < 97 || code > 122) {
        break;
      }
      hash = (hash * 31 + code) & 4095;
      offset = offset + 1;
    }
    const word: string = input.slice(start, offset);
    let slot: number = hash;
    while (ids[slot] !== 0 && keys[slot] !== word) {
      slot = (slot + 1) & 4095;
    }
    if (ids[slot] === 0) {
      if (terms === 4095) {
        tokens[0] = -1;
        return tokens;
      }
      terms = terms + 1;
      keys[slot] = word;
      ids[slot] = terms;
    }
    tokens.push(ids[slot]);
  }
  if (input.length > 0 && input.charCodeAt(input.length - 1) !== 10) {
    tokens.push(0);
    document = document + 1;
  }
  if (document !== rows) {
    tokens[0] = -1;
    return tokens;
  }
  tokens[0] = terms;
  tokens[1] = tokens.length;
  tokens[2] = document;
  return tokens;
}

function BuildPostings(tokens: number[], heads: number[], links: number[], documents: number[]): number {
  let document: number = tokens[2];
  let written: number = 0;
  for (let index: number = tokens[1] - 2; index >= 3; index = index - 1) {
    const term: number = tokens[index];
    if (term === 0) {
      document = document - 1;
      continue;
    }
    const first: number = heads[term];
    if (first !== 0 && documents[first] === document) {
      continue;
    }
    written = written + 1;
    documents[written] = document;
    links[written] = first;
    heads[term] = written;
  }
  return written;
}

function Rollup(tokens: number[], seed: number): number[] {
  const results: number[] = new Array<number>(195).fill(0);
  const terms: number = tokens[0];
  results[0] = terms;
  if (terms < 0) {
    return results;
  }
  results[1] = tokens[2];
  if (terms === 0) {
    return results;
  }
  const heads: number[] = new Array<number>(terms + 1).fill(0);
  const links: number[] = new Array<number>(tokens[1]).fill(0);
  const documents: number[] = new Array<number>(tokens[1]).fill(0);
  results[2] = BuildPostings(tokens, heads, links, documents);
  QueryPostings(terms, seed, heads, links, documents, results);
  return results;
}

function QueryPostings(terms: number, seed: number, heads: number[], links: number[], documents: number[], results: number[]): void {
  for (let query: number = 0; query < 96; query = query + 1) {
    let pool: number = terms;
    if (query % 4 === 0 && terms > 12) {
      pool = 12;
    }
    const leftTerm: number = 1 + (seed + query * 17) % pool;
    let rightTerm: number = 1 + (seed * 3 + query * 31 + 5) % pool;
    if (query % 11 === 0) {
      rightTerm = leftTerm;
    }
    let left: number = heads[leftTerm];
    let right: number = heads[rightTerm];
    let hits: number = 0;
    let sum: number = 0;
    while (left !== 0 && right !== 0) {
      const a: number = documents[left];
      const b: number = documents[right];
      if (a === b) {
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
}

function Rank(results: number[]): number {
  if (results[0] < 0) {
    return 1000003;
  }
  let digest: number = 17;
  for (let index: number = 0; index < results.length; index = index + 1) {
    digest = (digest * 131 + results[index]) % 1000003;
  }
  return digest;
}
