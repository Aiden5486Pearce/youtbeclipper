import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1',
});

const MODEL = 'llama-3.3-70b-versatile';

/**
 * Generates a bullet-point summary of the video transcript
 */
export async function generateSummary(transcriptText, segments) {
  if (!transcriptText || transcriptText.trim().length === 0) {
    throw new Error('No transcript available to summarize');
  }

  // If transcript is too long, truncate to fit context window
  let transcriptForSummary = transcriptText;
  const maxChars = 8000; // Conservative limit for the model
  if (transcriptText.length > maxChars) {
    // Try to truncate at a sentence boundary
    const truncated = transcriptText.substring(0, maxChars);
    const lastPeriod = truncated.lastIndexOf('.');
    if (lastPeriod > 0) {
      transcriptForSummary = truncated.substring(0, lastPeriod + 1);
    } else {
      transcriptForSummary = truncated;
    }
  }

  const systemPrompt = `You are a professional video summarizer. Create a concise, bullet-point summary of the video transcript.

Rules:
- Generate 5-10 bullet points that capture the key moments and main ideas
- Each bullet should be a complete, clear statement
- Focus on the most important content, not minor details
- Order bullets chronologically
- Keep each bullet under 15 words when possible
- Make the summary useful for someone who hasn't watched the video
- Only include information that is actually mentioned in the transcript
- Format as a plain text list with each bullet on a new line starting with "•"`;

  const userPrompt = `Here is the transcript of a video. Please summarize it into bullet points:\n\n${transcriptForSummary}`;

  const response = await client.chat.completions.create({
    model: MODEL,
    temperature: 0.3,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  const content = response.choices[0]?.message?.content ?? '';
  
  // Parse bullet points from the response
  const bullets = content
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('•') || line.startsWith('-') || line.startsWith('*'))
    .map(line => line.replace(/^[•\-*]\s*/, '').trim())
    .filter(bullet => bullet.length > 0);

  // If no bullets found, try splitting by newlines
  if (bullets.length === 0) {
    const lines = content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .filter(line => !line.match(/^summary:/i));
    
    if (lines.length > 0) {
      return {
        summary: lines.join('. '),
        summaryBullets: lines,
      };
    }
  }

  // Generate a prose summary from the bullets
  const summary = bullets.join('. ');

  return {
    summary,
    summaryBullets: bullets,
  };
}