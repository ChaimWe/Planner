import type { KeyboardEvent } from 'react';

/** Enter inside a date or time field picks the value. Without this the browser would also send the whole form. */
export const pickOnEnter = (e: KeyboardEvent<HTMLFormElement>) => {
  if (e.key === 'Enter' && (e.target as HTMLElement).closest('.ant-picker, .ant-select')) e.preventDefault();
};
