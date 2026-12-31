/** The new value, with every part that did not change taken from the old one. What is drawn from an unchanged part is then not drawn again.
 *  For plain data as it comes from the server. In a list, things with an id are matched by it and not by their place. */
export const keepSame = <T>(old: unknown, next: T): T => {
  if (Object.is(old, next)) return next;
  if (Array.isArray(old) && Array.isArray(next)) {
    const byId = new Map(old.flatMap((x) => (hasId(x) ? [[x.id, x]] : [])));
    const list = next.map((x, i) => keepSame(hasId(x) ? byId.get(x.id) : old[i], x));
    return (list.length === old.length && list.every((x, i) => Object.is(x, old[i])) ? old : list) as T;
  }
  if (!isRecord(old) || !isRecord(next)) return next;
  const keys = Object.keys(next);
  const made = Object.fromEntries(keys.map((k) => [k, keepSame(old[k], next[k])]));
  const same = keys.length === Object.keys(old).length && keys.every((k) => k in old && Object.is(made[k], old[k]));
  return (same ? old : made) as T;
};
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const hasId = (x: unknown): x is { id: string } => isRecord(x) && typeof x.id === 'string';

/** Sorts things into lists by key (one thing may have several). A list with the same things as before is the same list. */
export const groupSame = <T>(items: T[], keysOf: (item: T) => string[], old: Map<string, T[]>): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const item of items)
    for (const key of keysOf(item)) {
      const list = groups.get(key);
      if (list) list.push(item);
      else groups.set(key, [item]);
    }
  for (const [key, list] of groups) {
    const before = old.get(key);
    if (before?.length === list.length && list.every((x, i) => x === before[i])) groups.set(key, before);
  }
  return groups;
};
