import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import ffprobePath from '@ffprobe-installer/ffprobe';
import path from 'path';
import fs from 'fs';

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath.path);

const QUALITY_OUTPUT_OPTIONS = ['-crf', '18', '-preset', 'medium'];
const AUDIO_BITRATE = '192k';

/**
 * Extracts the audio track from a video file as an mp3.
 */
export function extractAudio(videoPath, jobId, storageDir) {
  const outputPath = path.join(storageDir, 'audio', `${jobId}.mp3`);

  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .noVideo()
      .audioCodec('libmp3lame')
      .audioBitrate('128k')
      .output(outputPath)
      .on('end', () => resolve(outputPath))
      .on('error', (err) => reject(err))
      .run();
  });
}

/**
 * Returns { width, height } of the source video.
 */
export function getVideoDimensions(videoPath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoPath, (err, metadata) => {
      if (err) return reject(err);
      const videoStream = metadata.streams.find((s) => s.codec_type === 'video');
      if (!videoStream) return reject(new Error('No video stream found'));
      resolve({ width: videoStream.width, height: videoStream.height });
    });
  });
}

export function extractSampleFrames(videoPath, start, end, intervalSec, outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  const duration = end - start;
  const pattern = path.join(outputDir, 'frame_%04d.png');

  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .setStartTime(start)
      .setDuration(duration)
      .videoFilters(`fps=1/${intervalSec}`)
      .output(pattern)
      .on('end', () => {
        const files = fs
          .readdirSync(outputDir)
          .filter((f) => f.startsWith('frame_'))
          .sort();

        const frames = files.map((filename, i) => ({
          time: i * intervalSec,
          path: path.join(outputDir, filename),
        }));

        resolve(frames);
      })
      .on('error', (err) => reject(err))
      .run();
  });
}

function escapePathForFilter(filePath) {
  return filePath.replace(/\\/g, '/').replace(/:/g, '\\:');
}

function buildCaptionsFilter(srtPath, burnCaptions) {
  if (!burnCaptions) return null;
  if (!srtPath || !fs.existsSync(srtPath) || fs.statSync(srtPath).size === 0) return null;

  const escapedSrtPath = escapePathForFilter(srtPath);
  return `subtitles=${escapedSrtPath}:force_style='FontName=Arial,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=0,Alignment=2,MarginV=90'`;
}

/**
 * Renders one highlight window as a standalone clip.
 *
 * options.format: 'vertical' (9:16, cropped - dynamically tracked if
 *   trackingCommandsPath is given, otherwise a static center-crop) or
 *   'horizontal' (keeps the original 16:9-ish framing, no crop at all).
 *
 * Never upscales beyond the source resolution - a low-res source video
 * stays low-res rather than being blown up to a fixed target and looking
 * soft/blurry.
 */
export function renderClip(videoPath, start, end, outputPath, options) {
  const {
    format,
    sourceWidth,
    sourceHeight,
    cropWidth,
    trackingCommandsPath,
    srtPath,
    burnCaptions = false,
  } = options;

  const duration = end - start;
  const hasTracking =
    trackingCommandsPath &&
    fs.existsSync(trackingCommandsPath) &&
    fs.statSync(trackingCommandsPath).size > 0;

  const filters = [];

  if (format === 'vertical') {
    if (hasTracking) {
      const escapedCmdPath = escapePathForFilter(trackingCommandsPath);
      filters.push(`sendcmd=f=${escapedCmdPath}`);
      filters.push(`crop@0=w=${cropWidth}:h=${sourceHeight}:y=0`);
    } else {
      filters.push('crop=ih*9/16:ih'); // static center-crop
    }

    // Only scale if the source is actually larger than our target - never
    // upscale a lower-resolution source, that's what causes blur.
    const targetHeight = Math.min(sourceHeight, 1920);
    if (targetHeight < sourceHeight) {
      filters.push(`scale=-2:${targetHeight}`);
    }
  } else {
    // horizontal - no crop, keep the original framing entirely.
    // -2 keeps width divisible by 2 (required by libx264) while preserving aspect.
    const targetHeight = Math.min(sourceHeight, 1080);
    if (targetHeight < sourceHeight) {
      filters.push(`scale=-2:${targetHeight}`);
    }
  }

  let captionsFilter = burnCaptions ? buildCaptionsFilter(srtPath, burnCaptions) : null;
  if (captionsFilter) filters.push(captionsFilter);

  const command = ffmpeg(videoPath).setStartTime(start).setDuration(duration);

  if (filters.length > 0) {
    command.videoFilters(filters);
  }

  return new Promise((resolve, reject) => {
    command
      .videoCodec('libx264')
      .audioCodec('aac')
      .audioBitrate(AUDIO_BITRATE)
      .outputOptions(QUALITY_OUTPUT_OPTIONS)
      .output(outputPath)
      .on('end', () => resolve(outputPath))
      .on('error', (err) => reject(err))
      .run();
  });
}
