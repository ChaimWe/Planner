import { computed } from 'mobx';
import { useCallback, useMemo, useRef } from 'react';
import { ui } from '../stores/ui.store';
import { groupSame, keepSame } from '../utils/keepSame';

/** Tools that keep what is passed to a part of the page the same while it did not change, so that only what changed is drawn. */

/** The value, or the one from the drawing before when they are equal. */
export const useSame = <T>(value: T): T => {
  const last = useRef(value);
  last.current = keepSame(last.current, value);
  return last.current;
};
/** Lists by key; a change in one list leaves the others the same. `keysOf` is written outside the component. */
export const useGroups = <T>(items: T[], keysOf: (item: T) => string[]): Map<string, T[]> => {
  const last = useRef(new Map<string, T[]>());
  return useMemo(() => (last.current = groupSame(items, keysOf, last.current)), [items, keysOf]);
};
/** One function for the whole life of the component, that always does what the last drawing meant. For events only. */
export const useAction = <A extends unknown[], R>(action: (...args: A) => R): ((...args: A) => R) => {
  const last = useRef(action);
  last.current = action;
  return useCallback((...args: A) => last.current(...args), []);
};
/** Whether a card or a day is picked. Only the one that was picked or let go is drawn again. Call inside observer(). */
export const useSelected = (key: string) => useMemo(() => computed(() => ui.selected.includes(key)), [key]).get();
