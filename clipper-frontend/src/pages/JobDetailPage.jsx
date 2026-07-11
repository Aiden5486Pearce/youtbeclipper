import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { getJob, generateSummary, getSummary } from '../api/jobs';
import { StageProgress } from '../components/StageProgress';
import styles from './JobDetailPage.module.css';
import { downloadClip } from '../api/jobs';
export function JobDetailPage() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState(null);
  const [showSummary, setShowSummary] = useState(false);

  useEffect(() => {
    loadJob();
    // Check if summary already exists
    loadSummary();
  }, [id]);

  const loadJob = async () => {
    try {
      const data = await getJob(id);
      setJob(data);
    } catch (error) {
      console.error('Failed to load job:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const data = await getSummary(id);
      if (data.summaryBullets) {
        setSummary(data);
        setShowSummary(true);
      }
    } catch (error) {
      // Summary doesn't exist yet, that's fine
      console.log('No summary found yet');
    }
  };

  const handleGenerateSummary = async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await generateSummary(id);
      setSummary(data);
      setShowSummary(true);
    } catch (error) {
      setSummaryError(error.message || 'Failed to generate summary');
      console.error('Summary generation failed:', error);
    } finally {
      setSummaryLoading(false);
    }
  };

  if (loading) return <div>Loading...</div>;
  if (!job) return <div>Job not found</div>;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1>Video Job Details</h1>
        <span className={styles.status}>{job.status}</span>
      </div>

      <div className={styles.info}>
        <p><strong>Source:</strong> {job.sourceType}</p>
        {job.sourceUrl && <p><strong>URL:</strong> {job.sourceUrl}</p>}
        <p><strong>Format:</strong> {job.outputFormat === 'vertical' ? '9:16' : '16:9'}</p>
        <p><strong>Created:</strong> {new Date(job.createdAt).toLocaleString()}</p>
      </div>

      <StageProgress status={job.status} />

      {/* Summary Section */}
      <div className={styles.summarySection}>
        <div className={styles.summaryHeader}>
          <h2>📝 Video Summary</h2>
          {!summary && (job.status === 'transcribing' || job.status === 'analyzing' || job.status === 'tracking-faces' || job.status === 'rendering' || job.status === 'done') && (
            <button
              onClick={handleGenerateSummary}
              disabled={summaryLoading || job.status === 'transcribing'}
              className={styles.summaryButton}
            >
              {summaryLoading ? '⏳ Generating...' : job.status === 'transcribing' ? '⏳ Waiting for transcription...' : '✨ Generate Summary'}
            </button>
          )}
          {summary && (
            <button
              onClick={() => setShowSummary(!showSummary)}
              className={styles.toggleButton}
            >
              {showSummary ? '🔽 Hide Summary' : '🔼 Show Summary'}
            </button>
          )}
        </div>

        {summaryError && (
          <div className={styles.error}>❌ {summaryError}</div>
        )}

        {showSummary && summary && (
          <div className={styles.summaryContent}>
            {summary.cached && (
              <span className={styles.cachedBadge}>✓ Cached</span>
            )}
            <div className={styles.bulletPoints}>
              {summary.summaryBullets.map((bullet, index) => (
                <div key={index} className={styles.bulletPoint}>
                  • {bullet}
                </div>
              ))}
            </div>
            <div className={styles.summaryMeta}>
              Generated: {new Date(summary.generatedAt).toLocaleString()}
            </div>
          </div>
        )}

        {!summary && job.status !== 'done' && job.status !== 'transcribing' && job.status !== 'analyzing' && (
          <p className={styles.summaryWaiting}>
            ⏳ Summary will be available once the video is processed.
          </p>
        )}
      </div>

      {/* Clips Section */}
      {job.clips && job.clips.length > 0 && (
        <div className={styles.clipsSection}>
          <h2>Generated Clips ({job.clips.length})</h2>
          <div className={styles.clipsGrid}>
            {job.clips.map((clip) => (
              <div key={clip.id} className={styles.clipCard}>
                <p>
                  <strong>⏱ Time:</strong> {clip.start.toFixed(1)}s - {clip.end.toFixed(1)}s
                </p>
                {clip.reason && (
                  <p>
                    <strong>💡 Why:</strong> {clip.reason}
                  </p>
                )}
                {clip.score && (
                  <p>
                    <strong>⭐ Score:</strong> <span className={styles.clipScore}>{clip.score}/10</span>
                  </p>
                )}
                <button
                  onClick={() => {
                    console.log('Downloading clip:', clip.id);
                    downloadClip(clip.id, `clip-${clip.id}.mp4`);
                  }}
                  className={styles.downloadLink}
                >
                  📥 Download Clip
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}