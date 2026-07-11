import ytdlp from 'yt-dlp-exec';
import ffmpegPath from 'ffmpeg-static';
import path from 'path';
import fs from 'fs';

/**
 * Downloads a YouTube video to /storage/videos/{jobId}.mp4
 * Returns the local file path once the download completes.
 */
export async function downloadYoutubeVideo(url, jobId, storageDir) {
  const outputPath = path.join(storageDir, 'videos', `${jobId}.mp4`);

  await ytdlp(url, {
    output: outputPath,
    // 'mp4' alone is a weak selector - it can silently grab a low-quality
    // legacy progressive stream (often 360p) instead of the best available
    // quality. This explicitly picks the best video+audio up to 1080p
    // (capped to keep file sizes/processing time reasonable) and merges
    // them into an mp4 container.
    format: 'bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best',
    mergeOutputFormat: 'mp4',
    noPlaylist: true,
    // Merging separate video+audio streams requires yt-dlp to shell out to
    // its own ffmpeg. Point it at the same ffmpeg-static binary our own
    // code uses, rather than relying on ffmpeg being on the system PATH -
    // without this, the merge silently fails and no output file appears.
    ffmpegLocation: ffmpegPath,
  });

  if (!fs.existsSync(outputPath)) {
    throw new Error(
      `yt-dlp reported success but no file was found at ${outputPath}. This usually means the video+audio merge failed - check that ffmpeg-static installed correctly.`,
    );
  }

  return outputPath;
}
