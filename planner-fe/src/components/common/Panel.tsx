import type { ReactNode } from 'react';
import css from './Panel.module.css';

export const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`${css.panel} ${className}`}>{children}</section>
);
