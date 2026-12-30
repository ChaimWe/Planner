import { App as AntApp, ConfigProvider } from 'antd';
import he from 'antd/locale/he_IL';
import { observer } from 'mobx-react';
import { Suspense, lazy, useEffect, useMemo, type ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useNavigate } from 'react-router-dom';
import { Shell } from './components/Shell/Shell';
import { Skeleton } from './components/common/Skeleton';
import { TOUCH, useMedia } from './hooks/useMedia';
import { useTeams } from './hooks/useTeams';
import { Assign } from './pages/Assign/Assign';
import { Compact } from './pages/Compact/Compact';
import { NotAllowed, NotFound, ServerError } from './pages/Errors/Errors';
import { Home } from './pages/Home/Home';
import { Accessibility, Consent, Cookies, Privacy, Terms } from './pages/Legal/Legal';
import { Login } from './pages/Login/Login';
import { MyData } from './pages/MyData/MyData';
import { Training } from './pages/Training/Training';
import { connectModal, connectNotify } from './services/notify';
import { startRealtime } from './services/realtime';
import { session } from './stores/session.store';
import { ui } from './stores/ui.store';
import { antdTheme } from './theme/antdTheme';
import type { Role } from './types/types';
import { canAssign, isAdmin, isLead, isOverTeams, seesManagement } from './utils/permissions';

const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const Excel = page(() => import('./pages/Excel/Excel'), 'Excel');
const Config = page(() => import('./pages/Config/Config'), 'Config');
const Users = page(() => import('./pages/Users/Users'), 'Users');
const Statistics = page(() => import('./pages/Statistics/Statistics'), 'Statistics');
const Duty = page(() => import('./pages/Duty/Duty'), 'Duty');
const Tables = page(() => import('./pages/Tables/Tables'), 'Tables');
const AdminPage = page(() => import('./pages/AdminPage/AdminPage'), 'AdminPage');
const AdminStatistics = page(() => import('./pages/AdminStatistics/AdminStatistics'), 'AdminStatistics');
const Notes = page(() => import('./pages/Notes/Notes'), 'Notes');
const Register = page(() => import('./pages/Register/Register'), 'Register');

const Notifier = () => {
  const { message, modal } = AntApp.useApp();
  useEffect(() => {
    connectNotify(message);
    connectModal(modal);
  }, [message, modal]);
  return null;
};
const Wait = () => <Skeleton rows={3} height={120} />;

/** Signed in, known, and agreed to the terms. */
const Private = observer(({ bare = false }: { bare?: boolean }) => {
  const { status } = session;
  useEffect(() => {
    if (status === 'ready') startRealtime(() => session.leave());
  }, [status]);
  switch (status) {
    case 'loading':
      return (
        <main className="splash">
          <Wait />
        </main>
      );
    case 'signedOut':
      return <Login />;
    case 'error':
      return <Navigate to="/serverError" replace />;
    case 'visitor':
      return <Navigate to={`/register/${encodeURIComponent(session.visitor!.username)}`} replace />;
    default:
      return session.me!.consent?.version !== session.me!.config.termsVersion ? (
        <Consent />
      ) : bare ? (
        <Outlet />
      ) : (
        <Shell />
      );
  }
});
/** The server refuses anyway; this spares the person a page of refusals. */
const Allow = observer(({ when }: { when: (role: { role: Role }) => boolean }) =>
  when(session.me!) ? <Outlet /> : <Navigate to="/notAuth" replace />,
);
const Chores = observer(() => {
  const { teams, loading } = useTeams();
  return loading ? (
    <Wait />
  ) : teams.some((t) => canAssign(session.me, 'chore', t)) ? (
    <Assign />
  ) : (
    <Navigate to="/notAuth" replace />
  );
});
const Broken = () => <Navigate to="/serverError" replace />;
const s = (path: string, el: ReactNode) => ({ path, element: <Suspense fallback={<Wait />}>{el}</Suspense> });

/** The old address of the managers' screen. It is one of the views of the home page now. */
const ManyTeams = () => {
  const go = useNavigate();
  useEffect(() => {
    ui.setHomeView('teams');
    go('/', { replace: true });
  }, [go]);
  return <Wait />;
};

const router = createBrowserRouter([
  { path: '/privacy', element: <Privacy /> },
  { path: '/terms', element: <Terms /> },
  { path: '/cookies', element: <Cookies /> },
  { path: '/accessibility', element: <Accessibility /> },
  { path: '/serverError', element: <ServerError /> },
  { path: '/notAuth', element: <NotAllowed /> },
  { path: '/setCookie', element: <Navigate to="/" replace /> },
  s('/register/:username', <Register />),
  { element: <Private bare />, errorElement: <Broken />, children: [{ path: '/electron', element: <Compact /> }] },
  {
    element: <Private />,
    errorElement: <Broken />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/training', element: <Training /> },
      { path: '/my-data', element: <MyData /> },
      s('/duty', <Duty />),
      { path: '/taskAssigner/chores', element: <Chores /> },
      { path: '/taskAssigner/shibutzByUsers', element: <Chores /> },
      {
        element: <Allow when={seesManagement} />,
        children: [
          { path: '/protected/shifts', element: <Assign /> },
          { path: '/protected/chores', element: <Assign /> },
          { path: '/protected/absence', element: <Assign /> },
          { path: '/protected/shibutzByUsers', element: <Assign /> },
          { path: '/protected/mainpage', element: <Home /> },
          s('/protected/excel', <Excel />),
          s('/protected/config', <Config />),
          s('/protected/users', <Users />),
          s('/protected/statistics', <Statistics />),
          s('/protected/notes', <Notes />),
        ],
      },
      { element: <Allow when={isOverTeams} />, children: [{ path: '/protected/admin/day', element: <ManyTeams /> }] },
      {
        element: <Allow when={isLead} />,
        children: [s('/protected/tables', <Tables />), s('/protected/duty', <Duty />)],
      },
      {
        element: <Allow when={isAdmin} />,
        children: [
          s('/private/adminPage', <AdminPage />),
          { path: '/protected/adminPage', element: <Navigate to="/private/adminPage" replace /> },
          s('/private/adminStatistics', <AdminStatistics />),
        ],
      },
    ],
  },
  { path: '*', element: <NotFound /> },
]);

export const App = observer(() => {
  const touch = useMedia(TOUCH);
  // The theme reads the colours from the page, so high contrast makes a new one too.
  const { dark, highContrast } = ui;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const theme = useMemo(() => antdTheme(dark, touch), [dark, highContrast, touch]);
  const nonce = document.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]')?.content;
  useEffect(() => {
    void session.load();
  }, []);
  return (
    <ConfigProvider
      locale={he}
      direction="rtl"
      theme={theme}
      csp={{ nonce }}
      button={{ autoInsertSpace: false }}
      modal={{ closable: { 'aria-label': 'סגירה' } }}
      drawer={{ closable: { 'aria-label': 'סגירה' } }}
    >
      <AntApp message={{ maxCount: 3 }}>
        <Notifier />
        <ErrorBoundary
          fallbackRender={() => (
            <main className="splash">
              <h1>משהו השתבש</h1>
              <p>רעננו את הדף כדי להמשיך.</p>
              <a href="/">חזרה לדף הבית</a>
            </main>
          )}
        >
          <RouterProvider router={router} />
        </ErrorBoundary>
      </AntApp>
    </ConfigProvider>
  );
});
