# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/TUHIN729/word-freq-01/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/TUHIN729/word-freq-01/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard)

Entry for the make.fun bounty
[u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636):
find the ten most frequent lowercase ASCII words in a text, fastest
correct program wins.

## Contract

- Grading runs `node main.ts` (Node.js 22, standard library only).
  `main.ts` is a one-line re-export of `main.mjs`, where the program lives,
  so the public sample check `node main.mjs < sample.txt` works too.
- For each test the program reads `/input/<id>.in` and writes
  `/output/<id>.out`: one line per word as `<word> <count>`, highest
  count first, ties in ascending bytewise (lexicographic) word order.
  Fewer than ten distinct words: all of them are written.
- With no `.in` file in `/input`, it reads stdin and writes stdout
  (the sample check above).

## Algorithm

One pass over the raw input bytes — no string splitting, no per-word
string allocation, no `Map`:

- Words are runs of bytes `>= 'a'`; every other input byte is whitespace
  (space, tab, LF, CR), so word boundaries cost one comparison per byte.
- A word of up to 11 letters is packed exactly into a base-27 integer
  key (digits 1..26, and 27^11 < 2^53, so the packing is lossless and
  different lengths never collide). The key *is* the word.
- A longer word keys on a 32-bit hash (of its packed 11-letter prefix
  plus its remaining bytes) with its length, and a hash match is always
  verified byte for byte against the stored first occurrence — native
  memcmp past 32 letters — so crafted hash collisions can never merge
  two different words, and words thousands of letters long that share
  a long prefix still count separately. `constructor` and friends are
  ordinary keys. The packing loop is bounded at 11 letters; extra
  letters are skipped by a tight scan.
- Counts live in a custom open-addressing hash table over typed arrays
  (`Float64Array` keys, `Int32Array` starts/lengths/counts), sized from
  the input length and grown at 75% load, with a slots list of occupied
  entries so selection scans distinct words only. Counts are 32-bit,
  so counts past 65,535 are exact.
- The best ten are selected in a single scan over distinct words,
  keeping a sorted top-10 and comparing candidates by count descending,
  then by exact bytewise word order (a word that begins another comes
  first) — ties at the 10th place are resolved by word order, never by
  arrival.

## Run

```sh
# sample check
printf 'beta alpha beta gamma alpha beta\ndelta alpha\n' | node main.mjs
# alpha 3
# beta 3
# delta 1
# gamma 1

# grading form (reads /input/<id>.in, writes /output/<id>.out)
node main.ts
```
