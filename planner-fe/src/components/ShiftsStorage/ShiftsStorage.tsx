import { observer } from 'mobx-react';
import { BsGripVertical } from 'react-icons/bs';
import { Link } from 'react-router-dom';
import { useBoard } from '../../hooks/useBoard';
import { session } from '../../stores/session.store';
import type { Kind } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { fmtTimes } from '../../utils/dates';
import { canEdit } from '../../utils/permissions';
import { KIND_NAMES, byOrder } from '../../utils/roster';
import { Ready } from '../common/Ready';
import { Pickable } from '../RosterDnd/RosterDnd';
import css from '../PeopleList/PeopleList.module.css';

/** What can be added to a day by hand. Fixed shifts are not here: their cards are on the board already. */
export const ShiftsStorage = observer(({ kind }: { kind: Kind }) => {
  const { active, shiftsState } = useBoard();
  const list = active.filter((s) => s.kind === kind && (kind !== 'shift' || s.optional)).sort(byOrder);
  return (
    <section data-tour="shifts-storage" className={css.group}>
      <h2 className="card-title">{KIND_NAMES[kind]} לשיבוץ</h2>
      <Ready of={[shiftsState]}>
        {() =>
          list.length ? (
            <ul className={`plain-list ${css.storageList}`}>
              {list.map((s) => (
                <li key={s.id} className={css.slotBox} style={shiftVars(s.color)} title={s.notes || undefined}>
                  <Pickable
                    type="shift"
                    id={s.id}
                    label={`${s.title}, ${fmtTimes(s)}. לחיצה בוחרת, ואז בוחרים יום בלוח`}
                  >
                    <span className={css.slot}>
                      <BsGripVertical className={css.drag} aria-hidden="true" />
                      <span>{s.title}</span>
                      <span className={`${css.time} num`}>{fmtTimes(s)}</span>
                    </span>
                  </Pickable>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`${css.empty} ${css.storage}`}>
              <span>
                אין {KIND_NAMES[kind]} לשיבוץ
                {canEdit(session.me) && (
                  <>
                    . <Link to="/protected/config">הוספה בהגדרות הצוות</Link>
                  </>
                )}
              </span>
            </p>
          )
        }
      </Ready>
    </section>
  );
});
