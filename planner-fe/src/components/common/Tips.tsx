import { Tooltip } from 'antd';
import { useEffect, useRef, useState, type HTMLAttributes, type PointerEvent } from 'react';
import css from './Tips.module.css';

interface Tip {
  text: string;
  place: { left: number; top: number; width: number; height: number };
}
/** The same wait as every other tooltip of the site. */
const WAIT_MS = 100;
/** A head whose parts explain themselves under the mouse (data-tip). One tooltip serves them all, and it is made only when the
 *  mouse arrives: a board has hundreds of such parts. The nearest positioned parent must be the same for the head and its parts. */
export const Tips = ({ children, ...rest }: HTMLAttributes<HTMLElement>) => {
  const [tip, setTip] = useState<Tip | null>(null);
  const on = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const move = (el: HTMLElement | null) => {
    if (el === on.current) return;
    on.current = el;
    clearTimeout(timer.current);
    setTip(null);
    if (!el) return;
    timer.current = setTimeout(() => {
      const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = el;
      setTip({ text: el.dataset.tip!, place: { left, top, width, height } });
    }, WAIT_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <header
      {...rest}
      onPointerOver={(e: PointerEvent) => move((e.target as HTMLElement).closest<HTMLElement>('[data-tip]'))}
      onPointerLeave={() => move(null)}
    >
      {children}
      {tip && (
        <Tooltip title={tip.text} open>
          <span className={css.place} style={tip.place} aria-hidden="true" />
        </Tooltip>
      )}
    </header>
  );
};
