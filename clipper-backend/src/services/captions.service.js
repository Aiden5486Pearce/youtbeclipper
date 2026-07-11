import fs from 'fs';

const MAX_WORDS_PER_CAPTION = 5;
const PAUSE_GAP_THRESHOLD = 0.6; // seconds

function formatSrtTimestamp(seconds) {
  const safeSeconds = Math.max(0, seconds);

  const ms = Math.round(safeSeconds * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const msRemainder = ms % 1000;

  return `${String(h).padStart(2, '0')}:${String(m).padStart(
    2,
    '0'
  )}:${String(s).padStart(2, '0')},${String(msRemainder).padStart(3, '0')}`;
}

function groupWordsIntoCaptions(words) {
  const chunks = [];
  let current = [];

  for (let i = 0; i < words.length; i++) {
    const currentWord = words[i];

    if (!currentWord.word || !currentWord.word.trim()) continue;

    current.push(currentWord);

    const nextWord = words[i + 1];

    const endsSentence = /[.!?]$/.test(currentWord.word.trim());

    const longPause =
      nextWord &&
      (nextWord.start - currentWord.end) > PAUSE_GAP_THRESHOLD;

    const reachedLimit = current.length >= MAX_WORDS_PER_CAPTION;

    if (endsSentence || longPause || reachedLimit) {
      chunks.push(current);
      current = [];
    }
  }

  if (current.length) {
    chunks.push(current);
  }

  return chunks;
}

export function generateCaptionsForClip(
  allWords,
  clipStart,
  clipEnd,
  outputSrtPath
) {
  // Include words that overlap the clip even slightly
  const wordsInRange = allWords.filter(
    (w) => w.end > clipStart && w.start < clipEnd
  );

  if (!wordsInRange.length) {
    fs.writeFileSync(outputSrtPath, '');
    return outputSrtPath;
  }

  const relativeWords = wordsInRange.map((w) => ({
    word: w.word,
    start: Math.max(0, w.start - clipStart),
    end: Math.max(0, w.end - clipStart),
  }));

  const chunks = groupWordsIntoCaptions(relativeWords);

  const srt = [];

  chunks.forEach((chunk, index) => {
    if (!chunk.length) return;

    const start = chunk[0].start;
    const end = chunk[chunk.length - 1].end;

    if (end <= start) return;

    const text = chunk
      .map((w) => w.word.trim())
      .filter(Boolean)
      .join(' ');

    if (!text) return;

    srt.push(
`${index + 1}
${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}
${text}
`
    );
  });

  fs.writeFileSync(outputSrtPath, srt.join('\n'));

  return outputSrtPath;
}