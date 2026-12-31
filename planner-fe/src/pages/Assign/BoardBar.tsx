import { Segmented } from 'antd';
import { memo } from 'react';
import { BsCheckCircle, BsCircle } from 'react-icons/bs';
import { BoardSlider } from '../../components/common/BoardSlider';
import { RangeNav, goToday } from '../../components/common/RangeNav';
import { ui } from '../../stores/ui.store';
import type { Kind } from '../../types/types';
import { addDays, fmtRange } from '../../utils/dates';
import { KIND_NAMES } from '../../utils/roster';
import css from './Assign.module.css';

interface Props {
  byUser: boolean;
  kind: Kind;
  kinds: Kind[];
  from: string;
  to: string;
  go: (users: boolean, kind?: Kind) => void;
  at: number;
  slide: (at: number) => void;
}
/** The bar above the board. A change in what is assigned does not draw it again. */
export const BoardBar = memo(({ byUser, kind, kinds, from, to, go, at, slide }: Props) => (
  <div className={css.bar}>
    <div className={css.view} data-tour="assign-view-toggle">
      <span>תצוגה:</span>
      <Segmented
        aria-label="דרך השיבוץ"
        value={byUser}
        onChange={(v) => go(v as boolean)}
        options={[
          { value: false, label: 'שיבוץ לפי משמרות' },
          { value: true, label: 'שיבוץ לפי עובדים' },
        ]}
      />
    </div>
    <BoardSlider at={at} slide={slide} label="גלילת הלוח לאורך השבועיים" />
    <div className={css.narrow}>
      <RangeNav
        label={fmtRange(from, to)}
        unit="שבוע"
        onPrevious={() => ui.setDate(addDays(ui.date, -7))}
        onNext={() => ui.setDate(addDays(ui.date, 7))}
        onToday={goToday}
      />
    </div>
    {!byUser && kinds.length > 1 && (
      <div className={css.kinds} data-tour="assign-type-buttons">
        <Segmented<Kind>
          aria-label="מה משבצים"
          value={kind}
          onChange={(k) => go(false, k)}
          options={kinds.map((k) => ({
            value: k,
            label: (
              <>
                {k === kind ? <BsCheckCircle aria-hidden="true" /> : <BsCircle aria-hidden="true" />}
                {KIND_NAMES[k]}
              </>
            ),
          }))}
        />
      </div>
    )}
  </div>
));
