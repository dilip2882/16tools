const WORDS_PER_MINUTE = 230;

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });
const sentenceSegmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });
const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export interface TextStats {
  words: number;
  characters: number;
  sentences: number;
  readingMinutes: number;
}

export function countText(text: string): TextStats {
  let words = 0;
  for (const segment of wordSegmenter.segment(text)) if (segment.isWordLike) words++;

  let sentences = 0;
  for (const segment of sentenceSegmenter.segment(text)) if (segment.segment.trim()) sentences++;

  let characters = 0;
  for (const _ of graphemeSegmenter.segment(text)) characters++;

  return {
    words,
    characters,
    sentences,
    readingMinutes: words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
  };
}
