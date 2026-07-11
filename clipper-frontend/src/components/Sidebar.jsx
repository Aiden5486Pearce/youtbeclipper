import { useAuth } from '../context/AuthContext';
import styles from './Sidebar.module.css';

export function Sidebar() {
  const { logout } = useAuth();

  return (
    <aside className={styles.sidebar}>
      <div>
        <div className={styles.wordmark}>
          <span className={styles.wordmarkDot} />
          Clipper
        </div>
        <p className={styles.tagline}>Feed it a video. Get back the clips worth posting.</p>
      </div>

      <div className={styles.footer}>
        <button className={styles.logoutButton} onClick={logout}>
          Sign out
        </button>
      </div>
    </aside>
  );
}
