import path from 'path';
import fs from 'fs';
import { VideoJob } from '../models/VideoJob.js';
import { Clip } from '../models/Clip.js';
import { downloadYoutubeVideo } from './ytdlp.service.js';
import { extractAudio, renderClip, getVideoDimensions } from './ffmpeg.service.js';
import { transcribeAudio } from './transcription.service.js';
import { findHighlights } from './highlights.service.js';
import { generateCaptionsForClip } from './captions.service.js';
import { buildFaceTrackingPlan } from './face-tracking.service.js';

const STORAGE_DIR = process.env.STORAGE_DIR || path.resolve('storage');

async function setStatus(jobId, status, extra = {}) {
  await VideoJob.findByIdAndUpdate(jobId, { status, ...extra });
}

/**
 * Runs the full pipeline for a job: (download if needed) -> extract audio
 * -> transcribe (with word-level timestamps) -> find highlights
 * -> (vertical format only) track the speaker's position -> render each
 * highlight as its own clip, in the format the user chose.
 *
 * Called fire-and-forget from the route handler right after job creation -
 * the client polls GET /jobs/:id for progress instead of blocking on this.
 */
export async function runPipeline(jobId) {
  try {
    const job = await VideoJob.findById(jobId);
    if (!job) throw new Error('Job not found');

    const isVertical = job.outputFormat === 'vertical';

    // --- 1. Ensure we have a local video file ---
    let videoFilePath = job.videoFilePath;

    if (job.sourceType === 'youtube') {
      await setStatus(jobId, 'downloading');
      videoFilePath = await downloadYoutubeVideo(job.sourceUrl, jobId.toString(), STORAGE_DIR);
      await VideoJob.findByIdAndUpdate(jobId, { videoFilePath });
    }

    // --- 2. Extract audio ---
    await setStatus(jobId, 'extracting-audio');
    const audioFilePath = await extractAudio(videoFilePath, jobId.toString(), STORAGE_DIR);
    await VideoJob.findByIdAndUpdate(jobId, { audioFilePath });

    // --- 3. Transcribe ---
    await setStatus(jobId, 'transcribing');
    const { text, segments, words } = await transcribeAudio(audioFilePath);
    await VideoJob.findByIdAndUpdate(jobId, {
      transcriptText: text,
      transcriptSegments: segments,
      transcriptWords: words,
    });

    if (segments.length === 0) {
      throw new Error('Transcription returned no segments - cannot find highlights');
    }

    // --- 4. Find highlight candidates ---
    await setStatus(jobId, 'analyzing');
    const highlights = await findHighlights(segments);
    await VideoJob.findByIdAndUpdate(jobId, { highlights });

    if (highlights.length === 0) {
      throw new Error('No highlight candidates were found in this video');
    }

    // --- 5. Face-tracking only matters for vertical (cropped) output -
    // a horizontal clip keeps the full original frame, so there's nothing
    // to track or crop toward. Skipping this stage entirely for horizontal
    // jobs also means they render noticeably faster.
    const { width: sourceWidth, height: sourceHeight } = await getVideoDimensions(videoFilePath);
    const cropWidth = isVertical ? Math.round(sourceHeight * (9 / 16)) : null;
    const trackingDir = path.join(STORAGE_DIR, 'tracking', jobId.toString());

    if (isVertical) {
      await setStatus(jobId, 'tracking-faces');
    }

    // --- 6. Render each highlight as its own clip ---
    await setStatus(jobId, 'rendering');
    const clipsDir = path.join(STORAGE_DIR, 'clips');
    const captionsDir = path.join(STORAGE_DIR, 'captions');
    fs.mkdirSync(clipsDir, { recursive: true });
    fs.mkdirSync(captionsDir, { recursive: true });

    for (let i = 0; i < highlights.length; i++) {
      const h = highlights[i];
      const srtPath = path.join(captionsDir, `${jobId}-${i}.srt`);
      const outputPath = path.join(clipsDir, `${jobId}-${i}.mp4`);

      if (job.burnCaptions) {
        generateCaptionsForClip(words, h.start, h.end, srtPath);
      }

      let trackingCommandsPath = null;
      if (isVertical) {
        const clipWorkDir = path.join(trackingDir, i.toString());
        fs.mkdirSync(clipWorkDir, { recursive: true });

        try {
          trackingCommandsPath = await buildFaceTrackingPlan(
            videoFilePath,
            h.start,
            h.end,
            cropWidth,
            clipWorkDir,
          );
        } catch (err) {
          console.warn(`Face tracking failed for clip ${i}, falling back to center-crop:`, err.message);
        }

        fs.rmSync(clipWorkDir, { recursive: true, force: true });
      }

      await renderClip(videoFilePath, h.start, h.end, outputPath, {
        format: job.outputFormat,
        sourceWidth,
        sourceHeight,
        cropWidth,
        trackingCommandsPath,
        srtPath,
        burnCaptions: job.burnCaptions,
      });

      await Clip.create({
        videoJobId: jobId,
        userId: job.userId,
        start: h.start,
        end: h.end,
        reason: h.reason,
        score: h.score,
        filePath: outputPath,
        faceTracked: !!trackingCommandsPath,
      });
    }

    await setStatus(jobId, 'done');
  } catch (err) {
    console.error(`Pipeline failed for job ${jobId}:`, err.message);
    await setStatus(jobId, 'failed', { errorMessage: err.message });
  }
}
