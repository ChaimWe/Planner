import { observer } from 'mobx-react';
import { useState } from 'react';
import { session } from '../../stores/session.store';
import css from './Avatar.module.css';

export const Avatar = observer(({ id, name, big = false }: { id: string; name: string; big?: boolean }) => {
  const [broken, setBroken] = useState(false);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
  // Photos come from the organisation's storage; the local copy has none, so it does not ask.
  const on = session.me && !session.me.config.local && !broken;
  return (
    <span className={`${css.avatar} ${big ? css.square : ''}`} aria-hidden="true">
      {on ? <img src={`/api/files/pictures/${id}`} alt="" loading="lazy" onError={() => setBroken(true)} /> : initials}
    </span>
  );
});
