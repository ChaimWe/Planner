import { useApi } from '../stores/data.store';
import { session } from '../stores/session.store';
import { ui } from '../stores/ui.store';
import type { Member, Roster, Shift, Team } from '../types/types';
import { withQuery } from '../services/api';

/** The teams of the current role, and the one being looked at. Call inside observer(). */
export const useTeams = () => {
  const state = useApi<Team[]>(session.me ? '/teams' : null, 'teams');
  const teams = state.data ?? [];
  const team = teams.find((t) => t.id === ui.teamId) ?? teams[0];
  return { ...state, teams, team };
};
export const useShifts = (teams: string[] | undefined, archived = false) =>
  useApi<Shift[]>(teams?.length ? withQuery('/shifts', { teams, archived: archived || undefined }) : null, 'shifts');
export const useMembers = (teams: string[] | undefined, archived = false) =>
  useApi<Member[]>(teams?.length ? withQuery('/members', { teams, archived: archived || undefined }) : null, 'members');
export const useRoster = (from: string, to: string, teams: string[] | undefined) =>
  useApi<Roster>(teams?.length ? withQuery('/assignments', { from, to, teams }) : null, 'assignments', 'shifts');
