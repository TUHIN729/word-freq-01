// Fastest Top-10 Word Frequency Sprint in Node.
// Reads lowercase ASCII words (a-z, whitespace separated) and writes the
// ten most frequent as "<word> <count>", count descending, then word
// ascending bytewise. In grading: /input/<id>.in -> /output/<id>.out.
// With no .in file in /input (the public sample check), stdin -> stdout.
//
// Method: one pass over the raw bytes, no string splitting and no
// per-word string allocation.
//   * A word of up to 11 letters is packed exactly into a base-27
//     integer key (digits 1..26 and 27^11 < 2^53, so the packing is
//     lossless and different lengths never collide): the key is the word.
//     The packing loop is bounded at 11 letters; any remaining letters
//     are skipped by a tight scan, so very long words cost one simple
//     comparison per extra letter.
//   * A longer word keys on a 32-bit hash of its packed prefix plus its
//     remaining bytes, with its length, and a hash match is always
//     verified byte for byte against the stored first occurrence
//     (native memcmp past 32 letters), so crafted hash collisions can
//     never merge two different words and words thousands of letters
//     long sharing a long prefix still count separately.
//   * Counts live in a custom open-addressing table over typed arrays,
//     sized from the input length and grown at 75% load. A slots list
//     records occupied entries so final selection scans distinct words
//     only, not the whole table. Counts are 32-bit (exact past 65,535),
//     and words like "constructor" are ordinary keys.
//   * The best ten are selected in one scan, comparing by count
//     descending then exact bytewise word order (a word that begins
//     another comes first), so ties at 10th place resolve by word
//     order, never by arrival order.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

function solve(buf) {
  const n = buf.length;
  let cap = 16384;
  while (cap < n / 16 && cap < 262144) cap <<= 1;
  let mask = cap - 1;
  let shift = 32 - Math.log2(cap);
  let growAt = cap * 0.75;
  let keys = new Float64Array(cap); // packed key (len<=11) or hash (len>11)
  let starts = new Int32Array(cap);
  let lens = new Int32Array(cap);
  let counts = new Int32Array(cap); // 0 = empty slot
  let slots = new Int32Array(cap); // occupied slot indices, for selection
  let distinct = 0;

  let i = 0;
  while (i < n) {
    // Skip whitespace: every non-letter byte in the input is whitespace
    // (space, tab, LF, CR -- all below 'a').
    while (i < n && buf[i] < 97) i++;
    if (i >= n) break;
    const start = i;
    let key = 0;
    let end11 = start + 11;
    if (end11 > n) end11 = n;
    while (i < end11 && buf[i] >= 97) {
      key = key * 27 + (buf[i] - 96);
      i++;
    }
    if (i === end11) {
      while (i < n && buf[i] >= 97) i++;
    }
    const len = i - start;
    if (len > 11) {
      // Hash the packed prefix (both halves) plus the remaining bytes;
      // exactness comes from the byte compare on a hash match below.
      let h = Math.imul(
        2166136261 ^ (key | 0) ^ Math.floor(key / 4294967296),
        16777619,
      );
      for (let j = start + 11; j < i; j++) h = Math.imul(h ^ buf[j], 16777619);
      key = h;
    }
    const x0 = key | 0;
    let idx = Math.imul(x0 ^ (x0 >>> 15), 2654435761) >>> shift;
    for (;;) {
      const c = counts[idx];
      if (c === 0) {
        keys[idx] = key;
        starts[idx] = start;
        lens[idx] = len;
        counts[idx] = 1;
        slots[distinct] = idx;
        if (++distinct > growAt) {
          const oKeys = keys, oStarts = starts, oLens = lens, oCounts = counts;
          cap <<= 1;
          mask = cap - 1;
          shift = 32 - Math.log2(cap);
          growAt = cap * 0.75;
          keys = new Float64Array(cap);
          starts = new Int32Array(cap);
          lens = new Int32Array(cap);
          counts = new Int32Array(cap);
          const nSlots = new Int32Array(cap);
          let nd = 0;
          for (let s = 0; s < oCounts.length; s++) {
            if (oCounts[s] === 0) continue;
            const y0 = oKeys[s] | 0;
            let id2 = Math.imul(y0 ^ (y0 >>> 15), 2654435761) >>> shift;
            while (counts[id2] !== 0) id2 = (id2 + 1) & mask;
            keys[id2] = oKeys[s];
            starts[id2] = oStarts[s];
            lens[id2] = oLens[s];
            counts[id2] = oCounts[s];
            nSlots[nd++] = id2;
          }
          slots = nSlots;
        }
        break;
      }
      if (keys[idx] === key && lens[idx] === len) {
        if (len <= 11) {
          counts[idx] = c + 1;
          break;
        }
        const s0 = starts[idx];
        let ok;
        if (len > 32) {
          ok = buf.compare(buf, start, start + len, s0, s0 + len) === 0;
        } else {
          let j = 0;
          while (j < len && buf[s0 + j] === buf[start + j]) j++;
          ok = j === len;
        }
        if (ok) {
          counts[idx] = c + 1;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }
  }

  // Select the best ten over distinct words: count desc, word asc.
  const top = new Int32Array(10);
  let topN = 0;
  let worstCount = 0;
  const lexLess = (aStart, aLen, bStart, bLen) => {
    const m = aLen < bLen ? aLen : bLen;
    for (let j = 0; j < m; j++) {
      const d = buf[aStart + j] - buf[bStart + j];
      if (d !== 0) return d < 0;
    }
    return aLen < bLen;
  };
  for (let si = 0; si < distinct; si++) {
    const s = slots[si];
    const c = counts[s];
    if (topN === 10) {
      if (c < worstCount) continue;
      if (c === worstCount) {
        const last = top[9];
        if (!lexLess(starts[s], lens[s], starts[last], lens[last])) continue;
      }
    }
    let pos = topN < 10 ? topN : 9;
    while (pos > 0) {
      const o = top[pos - 1];
      const oc = counts[o];
      if (oc > c) break;
      if (oc === c && lexLess(starts[o], lens[o], starts[s], lens[s])) break;
      pos--;
    }
    const hi = topN < 10 ? topN : 9;
    for (let k = hi; k > pos; k--) top[k] = top[k - 1];
    top[pos] = s;
    if (topN < 10) topN++;
    if (topN === 10) worstCount = counts[top[9]];
  }

  let out = '';
  for (let t = 0; t < topN; t++) {
    const s = top[t];
    out += buf.toString('latin1', starts[s], starts[s] + lens[s]) + ' ' + counts[s] + '\n';
  }
  return out;
}

let names = null;
try {
  names = readdirSync('/input').filter((f) => f.endsWith('.in'));
} catch {
  names = null;
}
if (names !== null && names.length > 0) {
  for (const name of names) {
    const answer = solve(readFileSync('/input/' + name));
    writeFileSync('/output/' + name.slice(0, -3) + '.out', answer);
  }
} else {
  process.stdout.write(solve(readFileSync(0)));
}
