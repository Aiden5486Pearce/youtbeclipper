import { useEffect, useState, useCallback, useRef } from 'react';
import { Sidebar } from '../components/Sidebar';
import { JobCard } from '../components/JobCard';
import * as jobsApi from '../api/jobs';
import styles from './DashboardPage.module.css';

const POLL_INTERVAL_MS = 6000;
const IN_PROGRESS_STATUSES = new Set([
  'queued',
  'downloading',
  'extracting-audio',
  'transcribing',
  'analyzing',
  'tracking-faces',
  'rendering',
]);

export function DashboardPage() {
  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [outputFormat, setOutputFormat] = useState('vertical');
  const [burnCaptions, setBurnCaptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [error, setError] = useState('');

  const pollRef = useRef(null);

  // `silent` skips the loading spinner - used for background polling so
  // the list doesn't flicker every few seconds while jobs are in progress.
  const loadJobs = useCallback(async (silent = false) => {
    if (!silent) setLoadingJobs(true);
    try {
      const data = await jobsApi.listJobs();
      setJobs(data);
      return data;
    } finally {
      if (!silent) setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function tick(silent) {
      const data = await loadJobs(silent);
      if (cancelled) return;

      // Keep polling as long as anything is still processing - this is
      // what makes the dashboard reflect real progress even if you never
      // click into a job's detail page.
      const anyInProgress = data.some((job) => IN_PROGRESS_STATUSES.has(job.status));
      if (anyInProgress) {
        pollRef.current = setTimeout(() => tick(true), POLL_INTERVAL_MS);
      }
    }

    tick(false);

    return () => {
      cancelled = true;
      clearTimeout(pollRef.current);
    };
  }, [loadJobs]);

  async function handleSubmitUrl(e) {
    e.preventDefault();
    const url = youtubeUrl.trim();
    if (!url) return;

    setError('');
    setSubmitting(true);
    try {
      await jobsApi.submitYoutubeUrl(url, outputFormat, burnCaptions);
      setYoutubeUrl('');
      await loadJobs();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not submit that URL.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setSubmitting(true);
    setUploadProgress(0);
    try {
      await jobsApi.submitUpload(file, outputFormat, burnCaptions, (progressEvent) => {
        const pct = Math.round((progressEvent.loaded / progressEvent.total) * 100);
        setUploadProgress(pct);
      });
      await loadJobs();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not upload that file.');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
      e.target.value = '';
    }
  }

  return (
    <div className={styles.layout}>
      <Sidebar />

      <main className={styles.main}>
        <header className={styles.header}>
          <h1 className={styles.title}>Find the clip worth posting</h1>
          <p className={styles.subtitle}>
            Drop in a YouTube link or upload a video. Clipper transcribes it, finds
            the strongest moments, and cuts them into standalone clips.
          </p>
        </header>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.optionsRow}>
          <div className={styles.optionGroup}>
            <span className={styles.optionLabel}>Output format</span>
            <div className={styles.radioGroup}>
              <label className={styles.radioOption}>
                <input
                  type="radio"
                  name="format"
                  checked={outputFormat === 'vertical'}
                  onChange={() => setOutputFormat('vertical')}
                  disabled={submitting}
                />
                Vertical 9:16 (Shorts/Reels)
              </label>
              <label className={styles.radioOption}>
                <input
                  type="radio"
                  name="format"
                  checked={outputFormat === 'horizontal'}
                  onChange={() => setOutputFormat('horizontal')}
                  disabled={submitting}
                />
                Horizontal 16:9 (original framing)
              </label>
            </div>
          </div>

          <label className={styles.checkboxOption}>
            <input
              type="checkbox"
              checked={burnCaptions}
              onChange={(e) => setBurnCaptions(e.target.checked)}
              disabled={submitting}
            />
            Burn in captions
          </label>
        </div>

        <form className={styles.urlForm} onSubmit={handleSubmitUrl}>
          <input
            className={styles.urlInput}
            placeholder="Paste a YouTube URL…"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            disabled={submitting}
          />
          <button className={styles.submitButton} type="submit" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Find clips'}
          </button>
        </form>

        <div className={styles.divider}>
          <span>or</span>
        </div>

        <label className={styles.uploadLabel}>
          <input
            type="file"
            accept="video/*"
            onChange={handleFileChange}
            disabled={submitting}
            className={styles.hiddenInput}
          />
          {uploadProgress !== null ? `Uploading… ${uploadProgress}%` : 'Upload a video file'}
        </label>

        <section className={styles.jobsSection}>
          <h2 className={styles.jobsHeading}>Your videos</h2>

          {loadingJobs && <p className={styles.mutedNote}>Loading…</p>}

          {!loadingJobs && jobs.length === 0 && (
            <p className={styles.mutedNote}>
              Nothing submitted yet. Paste a link or upload a file above to get started.
            </p>
          )}

          {jobs.map((job) => (
            <JobCard key={job._id} job={job} />
          ))}
        </section>
      </main>
    </div>
  );
}
