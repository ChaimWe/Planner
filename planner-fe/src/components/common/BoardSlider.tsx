import { Slider } from 'antd';
import { useState, type RefObject } from 'react';
import { useAction } from '../../hooks/useSame';
import css from './BoardSlider.module.css';

/** The slider above a wide board. It and the board move together: in Hebrew scrollLeft goes from 0 down. */
export const useBoardSlider = (box: RefObject<HTMLElement>) => {
  const [at, setAt] = useState(0);
  const room = () => Math.max(1, (box.current?.scrollWidth ?? 1) - (box.current?.clientWidth ?? 0));
  return {
    at,
    slide: useAction((v: number) => {
      setAt(v);
      if (box.current) box.current.scrollLeft = -(v / 100) * room();
    }),
    onScroll: () => setAt(Math.round((Math.abs(box.current?.scrollLeft ?? 0) / room()) * 100)),
  };
};
export const BoardSlider = ({ at, slide, label }: { at: number; slide: (v: number) => void; label: string }) => (
  <div className={css.slider}>
    <Slider value={at} onChange={slide} tooltip={{ open: false }} ariaLabelForHandle={label} />
  </div>
);
