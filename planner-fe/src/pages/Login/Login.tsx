import { LeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useState } from 'react';
import { Failed } from '../../components/common/Failed';
import { Skeleton } from '../../components/common/Skeleton';
import { api } from '../../services/api';
import { notify } from '../../services/notify';
import { session } from '../../stores/session.store';
import type { Role } from '../../types/types';
import { ROLE_NAMES } from '../../utils/permissions';
import { Split } from '../../components/Split/Split';
import css from './Login.module.css';

interface Options {
  mode: 'local' | 'sso';
  people: { username: string; name: string; roles: Role[]; team: string }[];
}
/** Signing in goes through the organisation. The local copy has no organisation, so it offers its made-up people instead. */
export const Login = observer(() => {
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState('');
  const load = () => {
    setError(null);
    api.get<Options>('/auth/options').then(setOptions, setError);
  };
  useEffect(() => {
    document.title = 'כניסה - Planner';
    load();
  }, []);
  const enter = async (username: string) => {
    setBusy(username);
    try {
      await session.signIn(username);
    } catch (e) {
      notify.error(e);
      setBusy('');
    }
  };
  return (
    <Split>
      <h1>
        מערכת Planner
        <br />
        הפלטפורמה לניהול הצוות
      </h1>
      <p className={css.sub}>משמרות, מטלות וחופשות במקום אחד</p>
      {error ? (
        <Failed error={error} retry={load} />
      ) : !options ? (
        <Skeleton rows={3} height={56} />
      ) : options.mode === 'sso' ? (
        <>
          <p className={css.lead}>הכניסה היא עם המשתמש של הארגון. לא צריך סיסמה נוספת.</p>
          <Button className={css.main} size="large" href="/api/auth/sso">
            כניסה עם המשתמש שלי
          </Button>
        </>
      ) : (
        <>
          <p className={css.lead}>זה עותק מקומי עם אנשים מומצאים. בחרו בתור מי להיכנס.</p>
          <div className={css.people}>
            {[
              ...options.people,
              { username: 'visitor1', name: 'אורח בלי משתמש', roles: ['visitor' as Role], team: '' },
            ].map((p) => (
              <button
                key={p.username}
                type="button"
                className={css.person}
                disabled={Boolean(busy)}
                aria-busy={busy === p.username}
                onClick={() => enter(p.username)}
              >
                <span>
                  {p.name}
                  <small>{[p.roles.map((r) => ROLE_NAMES[r]).join(', '), p.team].filter(Boolean).join(' - ')}</small>
                </span>
                <LeftOutlined aria-hidden="true" />
              </button>
            ))}
          </div>
        </>
      )}
    </Split>
  );
});
