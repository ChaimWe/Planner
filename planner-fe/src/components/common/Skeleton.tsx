import css from './Skeleton.module.css';

export const Skeleton = ({ rows = 4, height = 72 }: { rows?: number; height?: number }) => (
  <div className={css.skeleton} role="status">
    <span className="sr-only">טוען נתונים...</span>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className={css.bone} style={{ height }} />
    ))}
  </div>
);
