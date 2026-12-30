import { useLayoutEffect, useRef } from 'react';

/** The ways to write a name in its box, the preferred one first. The look of each is in the css module of the page, under [data-fit]. */
export type Fit = 'line' | 'wrap' | 'small' | 'up' | 'upSmall';

/** Chooses, for every button inside the box, the first way in which its whole name (the <strong>) is seen.
 *  A short shift whose name fits in no way grows down, but only into hours that are free in its own column (data-room, in minutes). */
export const useFitNames = <T extends HTMLElement>(waysOf: (button: HTMLElement) => Fit[]) => {
  const box = useRef<T>(null);
  const ways = useRef(waysOf);
  ways.current = waysOf;
  const fit = useRef(() => {
    const el = box.current;
    if (!el) return;
    const minute = el.clientHeight / 1440;
    for (const button of el.querySelectorAll<HTMLElement>('button[data-room]')) {
      const name = button.querySelector('strong');
      if (!name) continue;
      // Measured by layout, not by the drawn rectangle: a turned name and a scaled page give the same numbers.
      const short = () => Math.max(name.offsetTop + name.offsetHeight - button.clientHeight, -name.offsetTop);
      const whole = () =>
        name.scrollWidth <= name.clientWidth + 1 &&
        name.offsetLeft >= -1 &&
        name.offsetLeft + name.offsetWidth <= button.clientWidth + 1 &&
        // Written flat, the hours and the people under the name must not be cut at the side either.
        (button.dataset.fit!.startsWith('up') || button.scrollWidth <= button.clientWidth + 1);
      const list = ways.current(button);
      let done = false;
      // A title with more than the name of the shift (data-extra) is tried whole first, and only then as the name alone.
      for (const brief of name.querySelector('[data-extra]') ? [false, true] : [false]) {
        button.toggleAttribute('data-brief', brief);
        button.style.minHeight = '';
        delete button.dataset.grown;
        for (const way of list) {
          button.dataset.fit = way;
          if (whole() && short() <= 1) {
            done = true;
            break;
          }
        }
        if (done) break;
        const room = Number(button.dataset.room) * minute;
        for (const way of list) {
          button.dataset.fit = way;
          const need = button.offsetHeight + short() + 1;
          // The line at its side still shows the real length (--own).
          if (whole() && need <= room) {
            button.style.setProperty('--own', `${button.offsetHeight}px`);
            button.dataset.grown = '';
            button.style.minHeight = `${need}px`;
            done = true;
            break;
          }
        }
        if (done) break;
      }
      if (!done) button.dataset.fit = list.at(-1);
    }
  });
  // After every drawing: the names, the hours or the number of columns may have changed.
  useLayoutEffect(() => {
    fit.current();
  });
  useLayoutEffect(() => {
    if (!box.current) return undefined;
    let on = true;
    const seen = new ResizeObserver(() => fit.current());
    seen.observe(box.current);
    void document.fonts?.ready.then(() => {
      if (on) fit.current();
    });
    // Between a computer and a tablet the letters of the whole site change size, in a transition that ends after the box was measured.
    // A shift that changes its width does so in a transition too; one that is open under the mouse is measured after it closes.
    const letters = (e: TransitionEvent) => {
      const at = e.target as HTMLElement;
      if (
        e.propertyName === 'font-size' ||
        (e.propertyName === 'width' &&
          at.matches?.('button[data-room]:not(:focus-visible, [data-over])') &&
          box.current?.contains(at))
      )
        fit.current();
    };
    document.addEventListener('transitionend', letters);
    return () => {
      on = false;
      seen.disconnect();
      document.removeEventListener('transitionend', letters);
    };
  }, []);
  return box;
};
