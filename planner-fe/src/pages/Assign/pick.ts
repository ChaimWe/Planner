import { ui } from '../../stores/ui.store';

/** The square of a card, or the head of a day, picks it: then one person goes on all that were picked. */
export const pick = (key: string) => {
  if (!ui.selecting) ui.setSelecting(true);
  ui.toggleSelected(key);
  if (!ui.selected.length) ui.setSelecting(false);
};
