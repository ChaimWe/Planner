import { DownloadOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { Ready } from '../../components/common/Ready';
import { useApi } from '../../stores/data.store';
import css from './Training.module.css';

export const Training = observer(() => {
  const state = useApi<{ videos: { file: string; title: string }[]; desktopApp: boolean }>('/files/videos');
  const [at, setAt] = useState(0);
  return (
    <>
      <PageHeader title="לומדה PLANNER" />
      <Ready of={[state]}>
        {() => {
          const { videos, desktopApp } = state.data!;
          const now = videos[at];
          return (
            <>
              {now ? (
                <div className={css.learn}>
                  <div className={css.parts}>
                    <p className={css.learnTitle}>לומדה PLANNER</p>
                    <ol className={css.clips}>
                      {videos.map((v, i) => (
                        <li key={v.file}>
                          <button type="button" className={css.clip} aria-current={i === at} onClick={() => setAt(i)}>
                            {v.title}
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div>
                    <h2>{now.title}</h2>
                    <video
                      key={now.file}
                      controls
                      preload="metadata"
                      src={`/api/files/videos/${encodeURIComponent(now.file)}`}
                      aria-label={now.title}
                    />
                  </div>
                </div>
              ) : (
                <Empty
                  icon={<PlayCircleOutlined aria-hidden="true" />}
                  title="עדיין אין סרטוני הדרכה"
                  text="בינתיים, הסיור בתפריט האישי מסביר כל מסך."
                />
              )}
              {desktopApp && (
                <p>
                  <a href="/api/files/desktop-app">
                    <DownloadOutlined aria-hidden="true" /> הורדת התוכנה לשולחן העבודה
                  </a>
                </p>
              )}
            </>
          );
        }}
      </Ready>
    </>
  );
});
