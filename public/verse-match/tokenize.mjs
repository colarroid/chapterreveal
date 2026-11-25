// The words of a line as the model's numbers: the BERT tokenizer (lowercased,
// accents taken off, split at spaces and punctuation, then the longest pieces
// of each word found in vocab.txt), as bge-small-en-v1.5 was trained with.
// Plain JavaScript so the worker loads it as it is (no build step).

const MAX_TOKENS = 512;
const MAX_WORD_CHARS = 100;

/** vocab.txt (one piece a line, its number the line's) as a lookup. */
export function readVocab(text) {
  const vocab = new Map();
  text.split("\n").forEach((piece, i) => {
    if (piece) vocab.set(piece, i);
  });
  return vocab;
}

const isPunctuation = (ch) => {
  const c = ch.codePointAt(0);
  if ((c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126)) return true;
  return /\p{P}/u.test(ch);
};

const isChinese = (c) =>
  (c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf) || (c >= 0x20000 && c <= 0x2a6df) || (c >= 0x2a700 && c <= 0x2b73f) ||
  (c >= 0x2b740 && c <= 0x2b81f) || (c >= 0x2b820 && c <= 0x2ceaf) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0x2f800 && c <= 0x2fa1f);

/** The words and punctuation, cleaned as BERT's own normalizer does. */
export function basicTokens(text) {
  let clean = "";
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c === 0 || c === 0xfffd) continue;
    if (/\s/u.test(ch)) clean += " ";
    else if (/[\p{Cc}\p{Cf}]/u.test(ch)) continue;
    else if (isChinese(c)) clean += ` ${ch} `;
    else clean += ch;
  }
  clean = clean.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  const out = [];
  for (const word of clean.split(" ")) {
    let cur = "";
    for (const ch of word) {
      if (isPunctuation(ch)) {
        if (cur) out.push(cur);
        out.push(ch);
        cur = "";
      } else cur += ch;
    }
    if (cur) out.push(cur);
  }
  return out;
}

/** A word as the longest pieces the vocabulary has ("##" marks a piece inside a word). */
function wordPieces(word, vocab, unk) {
  const chars = [...word];
  if (chars.length > MAX_WORD_CHARS) return [unk];
  const ids = [];
  let start = 0;
  while (start < chars.length) {
    let end = chars.length;
    let id;
    while (start < end) {
      const piece = (start > 0 ? "##" : "") + chars.slice(start, end).join("");
      id = vocab.get(piece);
      if (id !== undefined) break;
      end--;
    }
    if (id === undefined) return [unk];
    ids.push(id);
    start = end;
  }
  return ids;
}

/** [CLS] the line's pieces [SEP], at most 512. */
export function tokenize(text, vocab) {
  const unk = vocab.get("[UNK]");
  const ids = [vocab.get("[CLS]")];
  for (const word of basicTokens(text)) {
    for (const id of wordPieces(word, vocab, unk)) ids.push(id);
    if (ids.length >= MAX_TOKENS - 1) break;
  }
  ids.length = Math.min(ids.length, MAX_TOKENS - 1);
  ids.push(vocab.get("[SEP]"));
  return ids;
}
