import { Popover, type PopoverProps } from 'antd';
import { useEffect, useRef, useState, type ReactNode } from 'react';

type Props = Omit<PopoverProps, 'content' | 'onOpenChange'> & {
  content: ReactNode;
  onOpenChange?: (open: boolean) => void;
};

/** A small window beside a button. It takes the focus when it opens, Escape closes it, and the focus returns to where it was. */
export const Pop = ({ content, open, onOpenChange, children, ...rest }: Props) => {
  const [own, setOwn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<Element | null>(null);
  const shown = open ?? own;
  const set = (v: boolean) => {
    setOwn(v);
    onOpenChange?.(v);
  };
  const close = useRef(() => {});
  close.current = () => set(false);
  useEffect(() => {
    if (!shown) return;
    from.current = document.activeElement;
    // Wait until it has its place: focusing it earlier would scroll the page.
    const wait = setTimeout(
      () =>
        box.current
          ?.querySelector<HTMLElement>('a[href], button:not([disabled]), input, textarea')
          ?.focus({ preventScroll: true }),
      150,
    );
    const key = (e: KeyboardEvent) => {
      // An open list inside closes first.
      if (e.key === 'Escape' && !box.current?.querySelector('[aria-expanded="true"]')) close.current();
    };
    document.addEventListener('keydown', key, true);
    return () => {
      // The box is read when closing, on purpose: it is not on the page yet when this effect starts.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const inside = box.current?.contains(document.activeElement);
      clearTimeout(wait);
      document.removeEventListener('keydown', key, true);
      if (document.activeElement === document.body || inside)
        (from.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    };
  }, [shown]);
  return (
    <Popover {...rest} trigger="click" open={shown} onOpenChange={set} content={<div ref={box}>{content}</div>}>
      {children}
    </Popover>
  );
};
