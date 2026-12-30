import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, monthGrid, specialDate, weekStart } from '../../src/utils/dates';

test('holidays agree with the fixed list of the old site for 2026', () => {
  const OLD: [string, string][] = [
    ['2026-09-25', 'ערב סוכות'],
    ['2026-09-26', 'סוכות'],
    ['2026-10-01', 'חול המועד סוכות'],
    ['2026-10-02', 'הושענא רבה'],
    ['2026-10-03', 'שמיני עצרת ושמחת תורה'],
    ['2026-12-05', 'חנוכה'],
    ['2026-03-03', 'פורים'],
    ['2026-03-04', 'שושן פורים'],
    ['2026-04-02', 'פסח'],
    ['2026-04-08', 'שביעי של פסח'],
    ['2026-04-14', 'יום השואה'],
    ['2026-04-21', 'יום הזיכרון'],
    ['2026-04-22', 'יום העצמאות'],
    ['2026-05-05', 'ל״ג בעומר'],
    ['2026-05-15', 'יום ירושלים'],
    ['2026-05-21', 'ערב שבועות'],
    ['2026-05-22', 'שבועות'],
    ['2026-07-02', 'צום י״ז בתמוז'],
    ['2026-07-23', 'תשעה באב'],
    ['2026-09-11', 'ערב ראש השנה'],
    ['2026-09-13', 'ראש השנה'],
    ['2026-09-14', 'צום גדליה'],
    ['2026-09-20', 'ערב יום כיפור'],
    ['2026-09-21', 'יום כיפור'],
  ];
  for (const [date, name] of OLD) assert.equal(specialDate(date), name, date);
});
test('the memorial days move away from the Sabbath, and each is once a year', () => {
  // Published dates of Independence Day.
  for (const d of ['2021-04-15', '2022-05-05', '2023-04-26', '2024-05-14', '2025-05-01', '2027-05-12', '2028-05-02'])
    assert.equal(specialDate(d), 'יום העצמאות', d);
  for (let y = 2024; y < 2034; y += 1) {
    const year = Array.from({ length: 365 }, (_, i) => specialDate(addDays(`${y}-01-01`, i)));
    for (const name of ['יום העצמאות', 'יום הזיכרון', 'יום השואה', 'תשעה באב', 'צום גדליה'])
      assert.equal(year.filter((x) => x === name).length, 1, `${name} ${y}`);
  }
});
test('weeks start on Sunday and a month is whole weeks', () => {
  assert.equal(weekStart('2026-12-30'), '2026-12-27');
  const grid = monthGrid('2026-12-30');
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[0], '2026-11-29');
  assert.ok(grid.includes('2026-12-31'));
});
