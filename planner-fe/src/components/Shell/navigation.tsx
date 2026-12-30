import type { ReactNode } from 'react';
import {
  BsAndroid,
  BsBell,
  BsCalendar4Week,
  BsGear,
  BsGraphUp,
  BsHouse,
  BsPersonPlus,
  BsPhone,
  BsPieChart,
  BsTable,
} from 'react-icons/bs';
import { ui } from '../../stores/ui.store';
import type { Me, Team } from '../../types/types';
import { MAIN_SECTION } from '../../types/types';
import { canAssign, isAdmin, isLead, isOverTeams, seesManagement } from '../../utils/permissions';

export interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  match?: string[];
  /** Lights up only while this is so, for two items that share an address. */ when?: () => boolean;
  onOpen?: () => void;
}

const many = () => ui.homeView === 'teams';
/** The menu of the original, in its order. On a phone the first four stand at the bottom and the rest open from "עוד". */
export const navFor = (me: Me, teams: Team[]): NavItem[] => {
  const over = isOverTeams(me);
  const home: NavItem = {
    to: '/',
    label: 'עמוד בית',
    icon: <BsHouse />,
    match: ['/', '/protected/mainpage'],
    ...(over
      ? {
          when: () => !many(),
          onOpen: () => {
            if (many()) ui.setHomeView('calendar');
          },
        }
      : {}),
  };
  const duty: NavItem = {
    to: isLead(me) ? '/protected/duty' : '/duty',
    label: 'טבלת תורנים',
    icon: <BsPhone />,
    match: ['/duty', '/protected/duty'],
  };
  const main = teams.some((t) => t.section === MAIN_SECTION);
  const users = ui.assignView === 'users';
  if (!seesManagement(me)) {
    return [
      home,
      ...(teams.some((t) => canAssign(me, 'chore', t))
        ? [
            {
              to: users ? '/taskAssigner/shibutzByUsers' : '/taskAssigner/chores',
              label: 'שיבוץ עובדים',
              icon: <BsCalendar4Week />,
              match: ['/taskAssigner'],
            },
          ]
        : []),
      ...(main ? [duty] : []),
    ];
  }
  return [
    home,
    { to: '/protected/excel', label: 'טבלת אקסל', icon: <BsTable /> },
    {
      to: users ? '/protected/shibutzByUsers' : '/protected/shifts',
      label: 'שיבוץ עובדים',
      icon: <BsCalendar4Week />,
      match: [
        '/protected/shifts',
        '/protected/chores',
        '/protected/absence',
        '/protected/shibutzByUsers',
        '/taskAssigner',
      ],
    },
    { to: '/protected/statistics', label: 'סטטיסטיקות', icon: <BsPieChart /> },
    { to: '/protected/users', label: 'הוספת משתמש', icon: <BsPersonPlus /> },
    { to: '/protected/config', label: 'הגדרות צוות', icon: <BsGear /> },
    ...(isAdmin(me)
      ? [
          { to: '/private/adminPage', label: 'הגדרות אדמין', icon: <BsAndroid /> },
          { to: '/private/adminStatistics', label: 'סטטיסטיקת על', icon: <BsGraphUp /> },
        ]
      : []),
    ...(over
      ? [
          {
            to: '/protected/admin/day',
            label: 'תצוגה רב צוותית',
            icon: <BsBell />,
            match: ['/', '/protected/mainpage'],
            when: many,
          },
        ]
      : []),
    ...(main ? [duty] : []),
  ];
};
export const isCurrent = (item: NavItem, path: string): boolean =>
  (!item.when || item.when()) &&
  [item.to, ...(item.match ?? [])].some((m) => (m === '/' ? path === '/' : path === m || path.startsWith(`${m}/`)));
