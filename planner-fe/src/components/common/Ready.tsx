import { observer } from 'mobx-react';
import type { ReactNode } from 'react';
import type { ApiState } from '../../stores/data.store';
import { Failed } from './Failed';
import { Skeleton } from './Skeleton';
import css from './Ready.module.css';

/** Loading, failed or ready: every page that reads data passes through here. */
export const Ready = observer(
  ({ of, children, skeleton }: { of: ApiState<unknown>[]; children: () => ReactNode; skeleton?: ReactNode }) => {
    const bad = of.find((s) => s.error);
    if (bad)
      return (
        <Failed
          error={bad.error}
          retry={() =>
            of.forEach((s) => {
              if (s.error) s.reload();
            })
          }
        />
      );
    if (of.some((s) => s.loading || s.data === undefined)) return skeleton ?? <Skeleton />;
    return <div className={css.reveal}>{children()}</div>;
  },
);
