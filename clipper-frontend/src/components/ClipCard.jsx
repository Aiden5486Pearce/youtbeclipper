import { useState } from 'react';
import * as jobsApi from '../api/jobs';
import styles from './ClipCard.module.css';

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function ClipCard({ clip, index, outputFormat }) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      await jobsApi.downloadClip(clip.id, `clip-${index + 1}.mp4`);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <span className={styles.index}>#{index + 1}</span>
        <span className={styles.time}>
          {formatTime(clip.start)} – {formatTime(clip.end)}
        </span>
        {typeof clip.score === 'number' && (
          <span className={styles.score}>score {clip.score}/10</span>
        )}
      </div>

      {outputFormat === 'vertical' && (
        <span className={`${styles.trackingBadge} ${clip.faceTracked ? styles.tracked : styles.centered}`}>
          {clip.faceTracked ? '● face-tracked crop' : '○ center crop'}
        </span>
      )}

      {clip.reason && <p className={styles.reason}>{clip.reason}</p>}

      <button className={styles.downloadButton} onClick={handleDownload} disabled={downloading}>
        {downloading ? 'Downloading…' : 'Download clip'}
      </button>
    </div>
  );
}
