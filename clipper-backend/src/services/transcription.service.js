import OpenAI from 'openai';
import fs from 'fs';

// Same pattern as the earlier project: Groq exposes an OpenAI-compatible
// API, so the official `openai` SDK works against it by swapping baseURL.
const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1',
});

/**
 * Transcribes an audio file and returns the full text, segment-level
 * timestamps (used for highlight detection), and word-level timestamps
 * (used for generating captions - a caption needs to know exactly when
 * each word starts/ends, not just each sentence).
 */
export async function transcribeAudio(audioFilePath) {
  const response = await client.audio.transcriptions.create({
    file: fs.createReadStream(audioFilePath),
    model: 'whisper-large-v3',
    response_format: 'verbose_json',
    timestamp_granularities: ['segment', 'word'],
  });

  const segments = (response.segments || []).map((s) => ({
    start: s.start,
    end: s.end,
    text: s.text.trim(),
  }));

  const words = (response.words || []).map((w) => ({
    word: w.word,
    start: w.start,
    end: w.end,
  }));

  return {
    text: response.text,
    segments,
    words,
  };
}
