import { useLayoutEffect, useRef } from 'react';

/** The ways to write a name in its box, the preferred one first. The look of each is in the css module of the page, under [data-fit]. */
export type Fit = 'line' | 'wrap' | 'small' | 'up' | 'upSmall';

/** Finds how to write the name of one button. It stops (yield) between writing to the page and measuring it, always in turn:
 *  write, measure, write. So all the buttons can take each step together. */
function* fitOne(button: HTMLElement, name: HTMLElement, list: Fit[], minute: number): Generator<undefined, void> {
  // Measured by layout, not by the drawn rectangle: a turned name and a scaled page give the same numbers.
  const short = () => Math.max(name.offsetTop + name.offsetHeight - button.clientHeight, -name.offsetTop);
  const whole = () =>
    name.scrollWidth <= name.clientWidth + 1 &&
    name.offsetLeft >= -1 &&
    name.offsetLeft + name.offsetWidth <= button.clientWidth + 1 &&
    // Written flat, the hours and the people under the name must not be cut at the side either.
    (button.dataset.fit!.startsWith('up') || button.scrollWidth <= button.clientWidth + 1);
  // A title with more than the name of the shift (data-extra) is tried whole first, and only then as the name alone.
  for (const brief of name.querySelector('[data-extra]') ? [false, true] : [false]) {
    button.toggleAttribute('data-brief', brief);
    button.style.minHeight = '';
    delete button.dataset.grown;
    let height = Infinity;
    for (const way of list) {
      button.dataset.fit = way;
      yield;
      if (whole() && short() <= 1) return;
      height = Math.min(height, button.offsetHeight);
      yield;
    }
    const room = Number(button.dataset.room) * minute;
    // To grow it needs more than its own height (a name that is not cut below was already taken above).
    if (room <= height + 2) continue;
    for (const way of list) {
      button.dataset.fit = way;
      yield;
      const own = button.offsetHeight;
      const need = own + short() + 1;
      const fits = whole() && need <= room;
      yield;
      if (!fits) continue;
      // The line at its side still shows the real length (--own).
      button.style.setProperty('--own', `${own}px`);
      button.dataset.grown = '';
      button.style.minHeight = `${need}px`;
      return;
    }
  }
  button.dataset.fit = list.at(-1);
}

/** Chooses, for every button inside the box, the first way in which its whole name (the <strong>) is seen.
 *  A short shift whose name fits in no way grows down, but only into hours that are free in its own column (data-room, in minutes).
 *  Every button has a place of its own (position: absolute), so none changes the measure of another. They are therefore written
 *  together and then measured together: the browser arranges the page about twenty times, and not a few times for every button. */
export const useFitNames = <T extends HTMLElement>(waysOf: (button: HTMLElement) => Fit[]) => {
  const box = useRef<T>(null);
  const ways = useRef(waysOf);
  ways.current = waysOf;
  // The size of the box and of its letters when the names were last measured.
  const measured = useRef('');
  const size = (el: HTMLElement) => `${el.clientWidth} ${el.clientHeight} ${getComputedStyle(el).fontSize}`;
  const fit = useRef((only?: HTMLElement) => {
    const el = box.current;
    if (!el) return;
    if (!only) measured.current = size(el);
    const minute = el.clientHeight / 1440;
    const buttons = only ? [only] : [...el.querySelectorAll<HTMLElement>('button[data-room]')];
    let open = buttons.flatMap((button) => {
      const name = button.querySelector('strong');
      return name ? [fitOne(button, name, ways.current(button), minute)] : [];
    });
    while (open.length) open = open.filter((one) => !one.next().done);
  });
  // After every drawing: the names, the hours or the number of columns may have changed.
  useLayoutEffect(() => {
    fit.current();
  });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    // An observer also reports once when it starts, with the size that was just measured.
    const seen = new ResizeObserver(() => {
      if (size(el) !== measured.current) fit.current();
    });
    seen.observe(el);
    const fonts = () => fit.current();
    document.fonts?.addEventListener('loadingdone', fonts);
    // Between a computer and a tablet the letters of the whole site change size, in a transition that ends after the box was measured.
    // A shift that changes its width does so in a transition too; one that is open under the mouse is measured after it closes.
    const letters = (e: TransitionEvent) => {
      const at = e.target as HTMLElement;
      if (e.propertyName === 'font-size') {
        if (el.contains(at) || size(el) !== measured.current) fit.current();
      } else if (
        e.propertyName === 'width' &&
        at.matches?.('button[data-room]:not(:focus-visible, [data-over])') &&
        el.contains(at)
      )
        fit.current(at);
    };
    document.addEventListener('transitionend', letters);
    return () => {
      seen.disconnect();
      document.fonts?.removeEventListener('loadingdone', fonts);
      document.removeEventListener('transitionend', letters);
    };
  }, []);
  return box;
};
