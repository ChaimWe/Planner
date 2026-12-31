import { useMemo } from 'react';
import { applyChanges, openSlots, type Change } from '../services/roster.actions';
import { notify } from '../services/notify';
import { ui } from '../stores/ui.store';
import type { Assignment, Member, Shift } from '../types/types';
import { addDays, fmtShort, weekStart } from '../utils/dates';
import { isAvailable, parseKey, recurs } from '../utils/roster';
import { useAction, useGroups, useSame } from './useSame';
import { useMembers, useRoster, useShifts, useTeams } from './useTeams';

export const BOARD_DAYS = 14;
// Always the same empty lists, so that a board without data is not drawn again and again.
const NO_SHIFTS: Shift[] = [];
const NO_MEMBERS: Member[] = [];
const NO_ASSIGNMENTS: Assignment[] = [];
const dateOf = (a: Assignment) => [a.date];
/** The two weeks of the assignment board, with the actions on it. The board and the tools beside it use the same one. */
export const useBoard = () => {
  const { team, ...teamState } = useTeams();
  const ids = team ? [team.id] : undefined;
  const from = weekStart(ui.date);
  const to = addDays(from, BOARD_DAYS - 1);
  const roster = useRoster(from, to, ids);
  const shiftsState = useShifts(ids);
  const membersState = useMembers(ids);
  const active = shiftsState.data ?? NO_SHIFTS;
  const members = membersState.data ?? NO_MEMBERS;
  const written = roster.data?.shifts;
  const others = roster.data?.people;
  /** Every shift and person the board knows, also those who are no longer in the team. */
  const all = useMemo(
    () => ({
      shifts: [...active, ...(written ?? []).filter((s) => !active.some((a) => a.id === s.id))],
      people: [
        ...members.map((m) => m.person),
        ...(others ?? []).filter((p) => !members.some((m) => m.person.id === p.id)),
      ],
    }),
    [active, members, written, others],
  );
  const known = useSame(all);
  const { shifts, people } = known;
  const assignments = roster.data?.assignments ?? NO_ASSIGNMENTS;
  const byDate = useGroups(assignments, dateOf);

  /** Puts one person on one slot or on all of them, and points out what may clash on the same day. */
  const placePerson = (person: string, targets: { shift: string; date: string }[]) => {
    const name = people.find((p) => p.id === person)?.name ?? 'המשתמש';
    const member = members.find((m) => m.person.id === person);
    const good = targets.filter((t) => !member || isAvailable(member, t.date));
    if (good.length < targets.length)
      notify.error(
        `${name} אינו פעיל בתאריך ${targets
          .filter((t) => !good.includes(t))
          .map((t) => fmtShort(t.date))
          .join(', ')} ולא ניתן לשבצו`,
      );
    const clash = good.flatMap((t) =>
      assignments
        .filter((a) => a.date === t.date && a.shift !== t.shift && a.people.includes(person))
        .flatMap((a) => {
          const s = shifts.find((x) => x.id === a.shift);
          return s && (s.kind !== 'shift' || shifts.find((x) => x.id === t.shift)?.kind === 'shift')
            ? [`${s.title} ב-${fmtShort(a.date)}`]
            : [];
        }),
    );
    const changes: Change[] = good.map((t) => ({ op: 'add', person, ...t }));
    void applyChanges(changes, known).then((done) => {
      if (done.length && clash.length) notify.warn(`שים לב, ל${name} יש גם ${clash.join(', ')}`);
    });
  };
  const placeShift = (shift: Shift, dates: string[]) => {
    const wrong = shift.kind === 'shift' && !shift.optional ? dates.filter((d) => !recurs(shift, d)) : [];
    if (wrong.length) {
      notify.error(`${shift.title} לא מוגדרת ליום הזה. אפשר לשנות את הימים שלה בהגדרות הצוות.`);
      return;
    }
    void openSlots(shift, dates);
  };
  /** A drop, or a tap after a tap: the same rules for both. */
  const drop = useAction((what: { type: 'person' | 'shift'; id: string }, where: { shift?: string; date: string }) => {
    const chosen = ui.selected;
    if (what.type === 'person') {
      if (!where.shift) return;
      const key = `${where.shift}|${where.date}`;
      placePerson(
        what.id,
        chosen.includes(key)
          ? chosen.filter((k) => k.includes('|')).map(parseKey)
          : [{ shift: where.shift, date: where.date }],
      );
    } else {
      const s = shifts.find((x) => x.id === what.id);
      if (s) placeShift(s, chosen.includes(where.date) ? chosen.filter((k) => !k.includes('|')) : [where.date]);
    }
    // People go one after another onto the same chosen cards; a shift added to the chosen days is done.
    if (what.type === 'shift') ui.clearSelection();
  });
  return {
    team,
    teamState,
    from,
    to,
    roster,
    shiftsState,
    membersState,
    active,
    shifts,
    people,
    members,
    known,
    assignments,
    byDate,
    drop,
  };
};
