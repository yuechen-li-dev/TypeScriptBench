// Builds a text, tokenizes it with a regular expression, counts words with a Map, collects distinct
// bigrams with a Set, and ranks the most frequent words.

const vocabulary: string[] = [
  "alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel",
  "india", "juliet", "kilo", "lima", "mike", "november", "oscar", "papa",
  "quebec", "romeo", "sierra", "tango", "uniform", "victor", "whiskey", "xray",
  "yankee", "zulu", "anchor", "harbor", "signal", "beacon", "compass", "lantern",
  "meadow", "river", "summit", "valley", "canyon", "glacier", "forest", "island",
  "orbit", "comet", "nebula", "quasar", "pulsar", "galaxy", "photon", "plasma",
  "copper", "silver", "cobalt", "nickel", "carbon", "argon", "helium", "neon",
  "maple", "cedar", "willow", "birch", "aspen", "spruce", "alder", "rowan",
];
const separators: string[] = [" ", ", ", ". ", "\n"];

function Run(size: number, seed: number): number {
  let state: number = seed % 65521;
  const next = (): number => {
    state = (state * 25173 + 13849) % 65521;
    return state;
  };
  const parts: string[] = [];
  for (let index: number = 0; index < size; index = index + 1) {
    let word: string = vocabulary[next() % vocabulary.length];
    if (next() % 5 === 0) {
      word = word[0].toUpperCase() + word.slice(1);
    }
    parts.push(word, separators[next() % separators.length]);
  }
  const text: string = parts.join("");

  const tokens: string[] = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const counts = new Map<string, number>();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  const bigrams = new Set<string>();
  for (let index: number = 0; index + 1 < tokens.length; index = index + 1) {
    bigrams.add(tokens[index] + " " + tokens[index + 1]);
  }
  const top = [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || (left[0] < right[0] ? -1 : 1))
    .slice(0, 10)
    .map(([word, count]) => `${word}:${count}`)
    .join(",");

  let digest: number = (tokens.length * 31 + bigrams.size) % 1000003;
  for (let index: number = 0; index < top.length; index = index + 1) {
    digest = (digest * 131 + top.charCodeAt(index)) % 1000003;
  }
  return digest;
}
