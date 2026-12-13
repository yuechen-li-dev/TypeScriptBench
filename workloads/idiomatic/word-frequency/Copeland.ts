// Copeland word frequency: the same text, tokenized with a portable pattern, counted with Tally,
// bigrams in a MutableSet, and the ten most frequent words ranked with stable SortedBy and Top.
// Copeland string literals keep backslashes, so the newline separator is built from its code.

function vocabulary(): string[] {
  return [
    "alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel",
    "india", "juliet", "kilo", "lima", "mike", "november", "oscar", "papa",
    "quebec", "romeo", "sierra", "tango", "uniform", "victor", "whiskey", "xray",
    "yankee", "zulu", "anchor", "harbor", "signal", "beacon", "compass", "lantern",
    "meadow", "river", "summit", "valley", "canyon", "glacier", "forest", "island",
    "orbit", "comet", "nebula", "quasar", "pulsar", "galaxy", "photon", "plasma",
    "copper", "silver", "cobalt", "nickel", "carbon", "argon", "helium", "neon",
    "maple", "cedar", "willow", "birch", "aspen", "spruce", "alder", "rowan",
  ];
}

function next(state: MutableArray<int>): int {
  state[0] = (state[0] * 25173 + 13849) % 65521;
  return state[0];
}

export function Run(size: int, seed: int): int {
  const words: string[] = vocabulary();
  const separators: string[] = [" ", ", ", ". ", String.FromCode(10)];
  const state: MutableArray<int> = MutableArray<int>(1);
  state[0] = seed % 65521;
  const parts: MutableList<string> = MutableList<string>();
  for (let index: int = 0; index < size; index = index + 1) {
    let word: string = words[next(state) % words.length];
    if (next(state) % 5 == 0) {
      word = String.AsciiUpper(String.Slice(word, 0, 1)) + String.Slice(word, 1, word.length);
    }
    parts.append(word);
    parts.append(separators[next(state) % separators.length]);
  }
  const text: string = String.Join(parts.freeze(), "");

  const tokens: string[] = String.Matches(String.AsciiLower(text), "[a-z]+");
  const counts: Map<string, int> = Tally(tokens, token => token);
  const bigrams: MutableSet<string> = MutableSet<string>();
  for (let index: int = 0; index + 1 < tokens.length; index = index + 1) {
    bigrams.add(tokens[index] + " " + tokens[index + 1]);
  }
  // Count descending, then word ascending: a stable sort by count over words already in order.
  const alphabetical: string[] = SortedBy(counts.keys(), word => word);
  const ranked: string[] = Top(alphabetical, 10, word => counts.get(word) ?? 0);
  const entries: string[] = collect (const word of ranked) {
    yield `${word}:${counts.get(word) ?? 0}`;
  };
  const top: string = String.Join(entries, ",");

  let digest: int = (tokens.length * 31 + bigrams.size) % 1000003;
  for (let index: int = 0; index < top.length; index = index + 1) {
    digest = (digest * 131 + String.CodeAt(top, index)) % 1000003;
  }
  return digest;
}
