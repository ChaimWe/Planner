import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { DEFAULT_SHIFTS } from '../src/config/defaultShifts';
import { VACATION_TRACKS } from '../src/types/types';
import { vacationDays } from '../src/utils/vacationTracks';

// The answers of the old system's own function for the same day, recorded once.
const old = JSON.parse(fs.readFileSync(new URL('./fixtures/old-vacation-days.json', import.meta.url), 'utf8')) as {
  now: string;
  days: Record<string, string[]>;
};
const title = (code: string) => DEFAULT_SHIFTS.find((s) => s.system === code)!.title;

for (const track of VACATION_TRACKS) {
  test(`track ${track} gives the same days as the old system`, () => {
    assert.deepEqual(
      [...new Set(vacationDays(track, old.now).map((d) => `${d.date} ${title(d.system)}`))].sort(),
      old.days[track],
    );
  });
}
