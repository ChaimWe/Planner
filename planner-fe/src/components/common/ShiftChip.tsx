import type { ReactNode } from 'react';
import type { Shift } from '../../types/types';
import { shiftVars } from '../../utils/color';
import css from './ShiftChip.module.css';

export const ShiftChip = ({ shift, children }: { shift: Pick<Shift, 'title' | 'color'>; children?: ReactNode }) => (
  <span className={css.chip} style={shiftVars(shift.color)}>
    <span>{shift.title}</span>
    {children}
  </span>
);
