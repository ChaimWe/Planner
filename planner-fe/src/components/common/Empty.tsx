import { InboxOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import css from './Empty.module.css';

export const Empty = ({
  title,
  text,
  action,
  icon = <InboxOutlined aria-hidden="true" />,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) => (
  <div className={css.empty}>
    <span aria-hidden="true">{icon}</span>
    <h2>{title}</h2>
    {text && <p>{text}</p>}
    {action}
  </div>
);
