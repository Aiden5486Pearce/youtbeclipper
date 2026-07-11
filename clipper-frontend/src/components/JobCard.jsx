import { Link } from 'react-router-dom';
import { StageProgress } from './StageProgress';
import styles from './JobCard.module.css';

function formatDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function JobCard({ job }) {
  return (
    <Link to={`/jobs/${job._id}`} className={styles.card}>
      <div className={styles.top}>
        <span className={styles.sourceTag}>{job.sourceType}</span>
        {job.outputFormat && (
          <span className={styles.formatTag}>
            {job.outputFormat === 'vertical' ? '9:16' : '16:9'}
          </span>
        )}
        <span className={styles.timestamp}>{formatDate(job.createdAt)}</span>
      </div>

      <p className={styles.title}>
        {job.sourceType === 'youtube' ? job.sourceUrl : 'Uploaded video'}
      </p>

      <StageProgress status={job.status} />
    </Link>
  );
}
