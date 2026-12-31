/** The pages that are downloaded only when they are opened. Each is written here once, so that the menu can bring it a moment before. */
export const load = {
  Excel: () => import('../pages/Excel/Excel'),
  Config: () => import('../pages/Config/Config'),
  Users: () => import('../pages/Users/Users'),
  Statistics: () => import('../pages/Statistics/Statistics'),
  Duty: () => import('../pages/Duty/Duty'),
  Tables: () => import('../pages/Tables/Tables'),
  AdminPage: () => import('../pages/AdminPage/AdminPage'),
  AdminStatistics: () => import('../pages/AdminStatistics/AdminStatistics'),
  Notes: () => import('../pages/Notes/Notes'),
  Register: () => import('../pages/Register/Register'),
  DayScreen: () => import('../pages/DayScreen/DayScreen'),
};
