import styles from './StageProgress.module.css';

const STAGES = [
  { key: 'queued', label: 'Queued' },
  { key: 'downloading', label: 'Download' },
  { key: 'extracting-audio', label: 'Audio' },
  { key: 'transcribing', label: 'Transcribe' },
  { key: 'analyzing', label: 'Analyze' },
  { key: 'tracking-faces', label: 'Track' },
  { key: 'rendering', label: 'Render' },
  { key: 'done', label: 'Done' },
];

export function StageProgress({ status }) {
  const isFailed = status === 'failed';
  const currentIndex = STAGES.findIndex((s) => s.key === status);

  return (
    <div className={styles.wrap}>
      {STAGES.map((stage, i) => {
        let state = 'pending';
        if (isFailed && i <= currentIndex) state = 'failed';
        else if (i < currentIndex || status === 'done') state = 'complete';
        else if (i === currentIndex) state = 'active';

        return (
          <div key={stage.key} className={styles.segment}>
            <div className={`${styles.tick} ${styles[state]}`} />
            <span className={`${styles.label} ${styles[state]}`}>{stage.label}</span>
          </div>
        );
      })}
    </div>
  );
}
