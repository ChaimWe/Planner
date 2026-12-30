import assert from 'node:assert/strict';
import test from 'node:test';
import { ROLES, type Actor, type Role } from '../src/types/types';
import { can } from '../src/utils/policy';

const T = 'team-1';
const actor = (role: Role, teams = [T]): Actor => ({
  personId: 'p',
  username: 'u',
  role,
  teams,
  all: role === 'admin' || role === 'seniorManager',
  isMonitor: false,
});
const who = (fn: (a: Actor) => boolean) => ROLES.filter((r) => fn(actor(r)));
const LEADS = ['teamLead', 'departmentLead', 'departmentHead', 'seniorManager', 'admin'];
const closed = { allowTaskAssign: false };
const open = { allowTaskAssign: true };

/** The table of roles and actions. A change here is a change of permissions: it must be on purpose. */
const TABLE: [string, (a: Actor) => boolean, string[]][] = [
  ['assign a shift', (a) => can.assign(a, T, 'shift', open), LEADS],
  ['assign an absence', (a) => can.assign(a, T, 'absence', open), LEADS],
  ['assign a chore', (a) => can.assign(a, T, 'chore', closed), ['taskAssigner', ...LEADS]],
  [
    'assign a chore where the team allows it',
    (a) => can.assign(a, T, 'chore', open),
    ['readonly', 'taskAssigner', ...LEADS],
  ],
  ['manage tasks', (a) => can.manageTasks(a, T), LEADS],
  ['write notes', (a) => can.writeNotes(a, T), LEADS],
  ['manage a team shift', (a) => can.manageShift(a, 'team', [T]), LEADS],
  [
    'manage a department shift',
    (a) => can.manageShift(a, 'department', [T]),
    ['departmentLead', 'departmentHead', 'seniorManager', 'admin'],
  ],
  ['manage a section shift', (a) => can.manageShift(a, 'section', []), ['admin']],
  ['set a weight', (a) => can.setWeight(a), ['teamLead', 'admin']],
  ['delete for ever', (a) => can.deleteForever(a), ['admin']],
  ['manage members', (a) => can.manageMembers(a, T), LEADS],
  ['administer', (a) => can.administer(a), ['admin']],
  ['read tables', (a) => can.readTables(a), LEADS],
  ['manage tables', (a) => can.manageTables(a), ['departmentLead', 'departmentHead', 'seniorManager', 'admin']],
  [
    'decide a vacation',
    (a) => can.decideVacation(a, T),
    ['teamLead', 'departmentLead', 'departmentHead', 'seniorManager'],
  ],
  ['make an admin', (a) => can.giveRole(a, 'admin'), ['admin']],
  ['make a senior manager', (a) => can.giveRole(a, 'seniorManager'), ['seniorManager', 'admin']],
  [
    'make a department lead',
    (a) => can.giveRole(a, 'departmentLead'),
    ['departmentLead', 'departmentHead', 'seniorManager', 'admin'],
  ],
  ['make a department head', (a) => can.giveRole(a, 'departmentHead'), ['departmentHead', 'seniorManager', 'admin']],
  [
    'write the night duty',
    (a) => can.editDuty(a, 'dutyNight'),
    ['departmentLead', 'departmentHead', 'seniorManager', 'admin'],
  ],
  ['write the contact lead', (a) => can.editDuty(a, 'contactLead'), LEADS],
];
for (const [name, fn, expected] of TABLE) test(`who may: ${name}`, () => assert.deepEqual(who(fn), expected));

test('a role never reaches a team it does not cover', () => {
  for (const role of ROLES.filter((r) => r !== 'admin' && r !== 'seniorManager')) {
    const a = actor(role, ['another']);
    assert.equal(
      can.assign(a, T, 'chore', open) ||
        can.manageTasks(a, T) ||
        can.manageMembers(a, T) ||
        can.writeNotes(a, T) ||
        can.manageShift(a, 'team', [T]) ||
        can.decideVacation(a, T),
      false,
      role,
    );
  }
});
test('a shift of two teams needs both', () =>
  assert.equal(can.manageShift(actor('departmentLead'), 'department', [T, 'another']), false));
