import { DownloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { observer } from 'mobx-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/common/PageHeader';
import { api } from '../../services/api';
import { confirm, notify } from '../../services/notify';
import { session } from '../../stores/session.store';
import { dayjs } from '../../utils/dates';
import css from './MyData.module.css';

/** What is kept about me: a copy to take, and erasure. */
export const MyData = observer(() => {
  const me = session.me!;
  const [busy, setBusy] = useState('');
  const download = async () => {
    setBusy('get');
    try {
      const data = await api.get('/me/data');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'planner-my-data.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy('');
    }
  };
  const erase = async () => {
    if (
      !(await confirm(
        'למחוק את המשתמש ואת כל המידע שלכם?',
        'השם, פרטי הקשר, השיבוצים, המשימות, ההודעות והבקשות יימחקו מיד. אי אפשר לבטל את זה. כדי לחזור למערכת, מישהו יצטרך להוסיף אתכם מחדש.',
        'מחיקת המשתמש שלי',
      ))
    )
      return;
    setBusy('erase');
    try {
      await api.del('/me');
      session.leave();
    } catch (e) {
      notify.error(e);
      setBusy('');
    }
  };
  return (
    <>
      <PageHeader title="המידע שלי" />
      <div className={css.text}>
        <dl className={css.details}>
          <dt>שם</dt>
          <dd>{me.name}</dd>
          <dt>שם משתמש</dt>
          <dd>
            <bdi>{me.username}</bdi>
          </dd>
          {me.phone && (
            <>
              <dt>טלפון</dt>
              <dd>
                <bdi>{me.phone}</bdi>
              </dd>
            </>
          )}
          {me.consent && (
            <>
              <dt>אישור התנאים</dt>
              <dd className="num">{dayjs(me.consent.at).format('DD/MM/YYYY HH:mm')}</dd>
            </>
          )}
        </dl>
        <p>
          לתיקון פרט שגוי, פנו לראש הצוות. ב<Link to="/privacy">מדיניות הפרטיות</Link> מפורט מה נשמר ולמה.
        </p>
        <h2>עותק של המידע</h2>
        <p>קובץ עם כל מה שהמערכת שומרת עליכם.</p>
        <div>
          <Button icon={<DownloadOutlined aria-hidden="true" />} loading={busy === 'get'} onClick={download}>
            הורדת המידע שלי
          </Button>
        </div>
        <h2>מחיקה</h2>
        <p>המשתמש והמידע האישי יימחקו לצמיתות, ותנותקו מהמערכת.</p>
        <div>
          <Button danger loading={busy === 'erase'} onClick={erase}>
            מחיקת המשתמש שלי
          </Button>
        </div>
      </div>
    </>
  );
});
