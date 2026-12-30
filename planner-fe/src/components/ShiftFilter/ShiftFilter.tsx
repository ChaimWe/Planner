import { Tree } from 'antd';
import { observer } from 'mobx-react';
import { BsSearch, BsX } from 'react-icons/bs';
import { useShifts, useTeams } from '../../hooks/useTeams';
import { ui } from '../../stores/ui.store';
import type { Kind } from '../../types/types';
import { KIND_NAMES, byOrder } from '../../utils/roster';
import { Ready } from '../common/Ready';
import css from './ShiftFilter.module.css';

const KINDS: Kind[] = ['shift', 'chore', 'absence'];
/** Which shifts the calendar shows. A kind is one tick; inside it every shift has its own. */
export const ShiftFilter = observer(({ teams }: { teams?: string[] }) => {
  const { team } = useTeams();
  const shifts = useShifts(teams ?? (team ? [team.id] : undefined));
  return (
    <section className={css.all} data-tour="shifts-selection" aria-label="מה להציג">
      <Ready of={[shifts]}>
        {() => {
          const all = shifts.data!;
          const kinds = KINDS.filter((k) => all.some((s) => s.kind === k));
          const checked = all.filter((s) => ui.shown.includes(s.kind) && !ui.hidden.includes(s.id)).map((s) => s.id);
          const onCheck = (keys: string[]) => {
            const next = new Set(keys);
            ui.setShown(KINDS.filter((k) => all.some((s) => s.kind === k && next.has(s.id))));
            // Inside a kind that stays on, what is not ticked is hidden. A kind switched off forgets its own ticks.
            ui.setHidden(
              all
                .filter((s) => !next.has(s.id) && all.some((x) => x.kind === s.kind && next.has(x.id)))
                .map((s) => s.id),
            );
          };
          const shownKinds = kinds.filter((k) => all.some((s) => s.kind === k && checked.includes(s.id)));
          const part = (k: Kind) => all.some((s) => s.kind === k && !checked.includes(s.id));
          return (
            <>
              <div className={css.tags}>
                {shownKinds.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={css.tag}
                    aria-label={`הסתרת ${KIND_NAMES[k]}`}
                    onClick={() => onCheck(checked.filter((id) => all.find((s) => s.id === id)?.kind !== k))}
                  >
                    {KIND_NAMES[k]}
                    {part(k) && ' (חלק)'}
                    <BsX aria-hidden="true" />
                  </button>
                ))}
                {!shownKinds.length && <span className={css.hint}>לא נבחר מה להציג</span>}
                <BsSearch aria-hidden="true" />
              </div>
              <div className={css.tree}>
                <Tree
                  checkable
                  selectable={false}
                  checkedKeys={checked}
                  onCheck={(k) => onCheck((k as React.Key[]).map(String))}
                  blockNode
                  treeData={kinds.map((k) => ({
                    key: `kind-${k}`,
                    title: KIND_NAMES[k],
                    children: all
                      .filter((s) => s.kind === k)
                      .sort(byOrder)
                      .map((s) => ({ key: s.id, title: s.notes ? `${s.title} - ${s.notes}` : s.title })),
                  }))}
                />
              </div>
            </>
          );
        }}
      </Ready>
    </section>
  );
});
