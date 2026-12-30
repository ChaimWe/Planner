import { useSyncExternalStore } from 'react';

export const useMedia = (query: string) =>
  useSyncExternalStore(
    (fn) => {
      const m = matchMedia(query);
      m.addEventListener('change', fn);
      return () => m.removeEventListener('change', fn);
    },
    () => matchMedia(query).matches,
  );
export const useIsPhone = () => useMedia('(max-width: 700px)');
/** A finger and no mouse, or a screen narrower than the site was drawn for. The same query as in tokens.css.
 *  any-hover and not hover: a laptop with a touch screen may say hover: none although it has a mouse. */
export const TOUCH = '(max-width: 1199px), (any-hover: none)';
