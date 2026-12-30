import type { ReactNode } from 'react';
import css from './Split.module.css';

/** The frame of the original's entry screens: the name of the site on one half, the page itself on the other. */
export const Split = ({ children, footer }: { children: ReactNode; footer?: ReactNode }) => (
  <div className={css.page}>
    <main className={css.half}>
      <div className={css.box}>{children}</div>
      {footer && <footer className={css.footer}>{footer}</footer>}
    </main>
    <div className={css.picture} aria-hidden="true">
      <p>ברוכים הבאים</p>
      <strong>Planner</strong>
    </div>
  </div>
);
