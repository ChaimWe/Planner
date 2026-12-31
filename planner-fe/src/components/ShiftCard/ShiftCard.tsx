import { CheckOutlined, CloseCircleFilled, CloseOutlined, StarFilled } from '@ant-design/icons';
import { Tooltip } from 'antd';
import { forwardRef, memo, type ReactNode } from 'react';
import type { Shift } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { fmtShort, fmtTimes } from '../../utils/dates';
import { KEY_SHIFT, staffingOf } from '../../utils/roster';
import { Avatar } from '../common/Avatar';
import css from './ShiftCard.module.css';

export interface CardPerson {
  id: string;
  name: string;
  /** What else they have that day: a leave, a chore. */ also?: Shift[];
}
interface Props {
  shift: Shift;
  date: string;
  people: CardPerson[];
  onOpen: () => void;
  chosen?: boolean;
  /** Given: the square in the head picks the card, for assigning one person to several. */ onPick?: () => void;
  onRemove?: () => void;
  onRemovePerson?: (id: string) => void;
  children?: ReactNode;
  tour?: string;
  empty?: string;
}
/** A shift as the original draws it: a coloured head with how many are on it, and under it a small card for every person.
 *  Drawn again only when what it is given changed. */
export const ShiftCard = memo(
  forwardRef<HTMLElement, Props>(
    ({ shift, date, people, onOpen, chosen, onPick, onRemove, onRemovePerson, children, tour, empty }, ref) => {
      const state = staffingOf(shift, people.length);
      const mark = chosen ? (
        <CheckOutlined aria-hidden="true" />
      ) : shift.operational ? (
        <StarFilled aria-hidden="true" />
      ) : null;
      const square = `${shift.operational ? `${KEY_SHIFT}, ` : ''}${fmtTimes(shift)}`;
      const count =
        state === 'none' ? `${people.length} משובצים` : `דרוש: ${shift.staffing} | משובצים: ${people.length}`;
      return (
        <article
          ref={ref}
          className={`${css.card} ${chosen ? css.chosen : ''}`}
          style={shiftVars(shift.color)}
          data-tour={tour}
          aria-label={`${shift.title}, ${fmtShort(date)}`}
        >
          <header className={css.head} data-tour={tour && `${tour}-header`}>
            <Tooltip title={onPick ? `${square}. לחיצה בוחרת את הכרטיס` : square}>
              {onPick ? (
                <button
                  type="button"
                  className={css.square}
                  aria-pressed={Boolean(chosen)}
                  aria-label={`בחירת ${shift.title}, ${fmtShort(date)}`}
                  data-tour="assign-select"
                  onClick={onPick}
                >
                  {mark}
                </button>
              ) : (
                <span className={css.square}>{mark}</span>
              )}
            </Tooltip>
            <Tooltip title={`${shift.title}, ${fmtTimes(shift)}`}>
              <button type="button" className={css.title} onClick={onOpen}>
                {shift.title}
                <span className="sr-only">
                  , {fmtTimes(shift)}
                  {shift.operational ? `, ${KEY_SHIFT}` : ''}
                </span>
              </button>
            </Tooltip>
            {shift.staffing > 0 && (
              <Tooltip title={count}>
                <span className={`${css.badge} ${css[state]} num`} role="img" aria-label={count}>
                  {people.length}/{shift.staffing}
                </span>
              </Tooltip>
            )}
          </header>
          {onRemove && (
            <button
              type="button"
              className={css.x}
              title="הסרה מהשיבוץ"
              aria-label={`הסרת ${shift.title} מיום ${fmtShort(date)}`}
              onClick={onRemove}
            >
              <CloseOutlined aria-hidden="true" />
            </button>
          )}
          {people.length ? (
            <ul className={`plain-list ${css.people}`}>
              {people.map((p) => (
                <li key={p.id}>
                  <div className={`${css.person} ${p.also?.length ? css.away : ''}`} data-tour="user-card">
                    {p.also && p.also.length > 0 && (
                      <span className={css.tag} title={p.also.map((s) => `${s.title}, ${fmtTimes(s)}`).join('\n')}>
                        <span className="sr-only">גם: </span>
                        {p.also.map((s) => s.title).join(', ')}
                      </span>
                    )}
                    <Avatar id={p.id} name={p.name} big />
                    <span className={css.name} title={p.name}>
                      {p.name}
                    </span>
                    {onRemovePerson && (
                      <button
                        type="button"
                        className={css.remove}
                        title="הסרה מהשיבוץ"
                        aria-label={`הסרת ${p.name} מ${shift.title}, ${fmtShort(date)}`}
                        onClick={() => onRemovePerson(p.id)}
                      >
                        <CloseCircleFilled aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className={css.empty}>
              <span>אין עדיין שיבוצים {empty ?? 'למשמרת זו'}</span>
              {onRemovePerson && <span>(*יש לגרור משתמשים)</span>}
            </p>
          )}
          {children}
        </article>
      );
    },
  ),
);
export const hereClass = css.here;
