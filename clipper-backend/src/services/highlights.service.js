import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1',
});

const MODEL = 'llama-3.3-70b-versatile';
const MAX_CANDIDATES = 5;
const MIN_DURATION = 20;
const MAX_DURATION = 60;
const START_PADDING = 0.8;
const END_PADDING = 1.2;

function buildTranscriptBlock(segments) {
  return segments
    .map((s) => `[${s.start.toFixed(1)}-${s.end.toFixed(1)}] ${s.text}`)
    .join('\n');
}

function extractJson(raw) {
  const cleaned = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

/** Index of the segment containing `time`, or the closest one before it if it falls in a gap. */
function findSegmentIndexContaining(time, segments) {
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].start <= time && time <= segments[i].end) return i;
  }
  let closest = 0;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].start <= time) closest = i;
  }
  return closest;
}

// ADD THIS FUNCTION - it was missing
function padClip(start, end, transcriptEnd) {
  return {
    start: Math.max(0, start - START_PADDING),
    end: Math.min(transcriptEnd, end + END_PADDING),
  };
}

// ADD THIS FUNCTION - find natural breaks
function findNaturalBreakPoints(segments) {
  const breaks = [];
  for (let i = 1; i < segments.length; i++) {
    const gap = segments[i].start - segments[i-1].end;
    // If there's a gap of 1.5 seconds or more, it's likely a scene change
    if (gap > 1.5) {
      breaks.push({
        index: i,
        time: segments[i].start,
        gapSize: gap
      });
    }
  }
  return breaks;
}

function buildClipFromSegments(desiredStart, desiredEnd, segments) {
  const naturalBreaks = findNaturalBreakPoints(segments);
  const transcriptEnd = segments[segments.length - 1].end;
  
  // First, snap to sentence boundaries
  const padded = padClip(desiredStart, desiredEnd, transcriptEnd);
  
  let startIdx = findSegmentIndexContaining(padded.start, segments);
  let endIdx = findSegmentIndexContaining(padded.end, segments);
  
  if (endIdx < startIdx) {
    endIdx = startIdx;
  }
  
  let start = segments[startIdx].start;
  let end = segments[endIdx].end;
  
  // Try to expand to reach minimum duration
  let expandedStart = startIdx;
  let expandedEnd = endIdx;
  
  // Expand backward first (less likely to cut mid-action)
  while (end - start < MIN_DURATION && expandedStart > 0) {
    expandedStart--;
    const newStart = segments[expandedStart].start;
    if (end - newStart <= MAX_DURATION) {
      startIdx = expandedStart;
      start = newStart;
    } else {
      break;
    }
  }
  
  // If still too short, expand forward
  while (end - start < MIN_DURATION && expandedEnd < segments.length - 1) {
    expandedEnd++;
    const newEnd = segments[expandedEnd].end;
    if (newEnd - start <= MAX_DURATION) {
      endIdx = expandedEnd;
      end = newEnd;
    } else {
      break;
    }
  }
  
  // If STILL too short, force expand
  if (end - start < MIN_DURATION) {
    while (end - start < MIN_DURATION && startIdx > 0) {
      startIdx--;
      start = segments[startIdx].start;
    }
    while (end - start < MIN_DURATION && endIdx < segments.length - 1) {
      endIdx++;
      end = segments[endIdx].end;
    }
  }
  
  // Trim if too long - prefer cutting at natural breaks
  while (end - start > MAX_DURATION && startIdx < endIdx) {
    // Check if there's a natural break near the end that we can cut at
    let breakNearEnd = null;
    for (const b of naturalBreaks) {
      if (b.index <= endIdx && b.index > startIdx) {
        // Check if cutting at this break would give us a valid duration
        const potentialEnd = segments[b.index].start;
        if (potentialEnd - start <= MAX_DURATION) {
          breakNearEnd = b;
          break; // Use the first valid break we find
        }
      }
    }
    
    if (breakNearEnd) {
      // Cut at the natural break (end of previous segment)
      endIdx = breakNearEnd.index - 1;
      // If endIdx is less than startIdx, we need to adjust
      if (endIdx < startIdx) {
        endIdx = startIdx + 1;
        if (endIdx >= segments.length) {
          endIdx = segments.length - 1;
        }
      }
      end = segments[endIdx].end;
    } else {
      // No suitable natural break found, trim from start
      if (startIdx + 1 < endIdx) {
        startIdx++;
        start = segments[startIdx].start;
      } else if (endIdx > startIdx) {
        endIdx--;
        end = segments[endIdx].end;
      } else {
        break;
      }
    }
  }
  
  // Final safety check - ensure we have at least some content
  if (startIdx === endIdx && end - start < 2) {
    if (endIdx < segments.length - 1) {
      endIdx++;
      end = segments[endIdx].end;
    } else if (startIdx > 0) {
      startIdx--;
      start = segments[startIdx].start;
    }
  }
  
  // Final check to ensure duration is within bounds
  if (end - start > MAX_DURATION) {
    // Force trim from start if still too long
    while (end - start > MAX_DURATION && startIdx < endIdx) {
      startIdx++;
      start = segments[startIdx].start;
    }
  }
  
  if (end - start < MIN_DURATION) {
    // Force expand if still too short
    while (end - start < MIN_DURATION && startIdx > 0) {
      startIdx--;
      start = segments[startIdx].start;
    }
    while (end - start < MIN_DURATION && endIdx < segments.length - 1) {
      endIdx++;
      end = segments[endIdx].end;
    }
  }
  
  return { start, end };
}

/** Drops candidates that heavily overlap a higher-scored one already kept */
function dedupeOverlapping(clips) {
  const kept = [];
  for (const clip of clips) {
    const overlapsExisting = kept.some((k) => {
      const overlapStart = Math.max(k.start, clip.start);
      const overlapEnd = Math.min(k.end, clip.end);
      const overlap = Math.max(0, overlapEnd - overlapStart);
      const shorterDuration = Math.min(k.end - k.start, clip.end - clip.start);
      return overlap > shorterDuration * 0.5;
    });
    if (!overlapsExisting) kept.push(clip);
  }
  return kept;
}

export async function findHighlights(segments) {
  const transcriptBlock = buildTranscriptBlock(segments);

  const systemPrompt = `You select the most compelling short clips from a video transcript for social media (Reels/Shorts/TikTok).

Look for moments that are: emotionally strong, surprising, funny, a strong standalone quote, or a clear self-contained idea that makes sense without extra context.

Respond with ONLY a JSON array, no other text, no markdown fences. Each item:
{"start": <number, seconds>, "end": <number, seconds>, "reason": "<short reason this clip works>", "score": <0-10, higher is more compelling>}

Return at most ${MAX_CANDIDATES} clips, sorted by score descending. Use timestamps from the transcript - exact precision isn't critical, the boundaries will be adjusted to the nearest full sentence automatically.`;

  const response = await client.chat.completions.create({
    model: MODEL,
    temperature: 0.4,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: transcriptBlock },
    ],
  });

  const raw = response.choices[0]?.message?.content ?? '[]';

  let candidates;
  try {
    candidates = extractJson(raw);
  } catch {
    throw new Error(`Highlight detection returned unparseable output: ${raw.slice(0, 200)}`);
  }

  if (!Array.isArray(candidates)) {
    throw new Error('Highlight detection did not return an array');
  }

  const validCandidates = candidates.filter(
    (c) => typeof c.start === 'number' && typeof c.end === 'number' && c.end > c.start,
  );

  const snapped = validCandidates.map((c) => {
    const { start, end } = buildClipFromSegments(c.start, c.end, segments);
    return { start, end, reason: c.reason, score: c.score };
  });

  return dedupeOverlapping(snapped).slice(0, MAX_CANDIDATES);
}