import { SlidersOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, type ReactNode } from 'react';
import { ui } from '../../stores/ui.store';
import css from './PageHeader.module.css';

export const PageHeader = observer(
  ({
    title,
    subtitle,
    children,
    tools = false,
    shown = false,
  }: {
    title: string;
    subtitle?: ReactNode;
    children?: ReactNode;
    tools?: boolean;
    /** The original has no page titles: on a computer only a screen reader gets it, unless asked for. */ shown?: boolean;
  }) => {
    useEffect(() => {
      document.title = `${title} - Planner`;
    }, [title]);
    return (
      <header className={`${css.header} ${shown ? css.headerShown : ''}`}>
        <div className={css.titles}>
          <h1 tabIndex={-1} id="page-title">
            {title}
          </h1>
          {subtitle && <p className={css.subtitle}>{subtitle}</p>}
        </div>
        {(children || tools) && (
          <div className={css.actions}>
            {children}
            {tools && (
              <Button
                className={css.toolsButton}
                icon={<SlidersOutlined aria-hidden="true" />}
                onClick={() => ui.setTools(true)}
                aria-expanded={ui.toolsOpen}
              >
                סינון וכלים
              </Button>
            )}
          </div>
        )}
      </header>
    );
  },
);
