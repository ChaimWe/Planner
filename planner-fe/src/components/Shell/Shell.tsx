import {
  BulbOutlined,
  DownloadOutlined,
  InfoCircleOutlined,
  LogoutOutlined,
  MenuOutlined,
  PlayCircleOutlined,
  TableOutlined,
} from '@ant-design/icons';
import { Button, Drawer, Switch, Tooltip } from 'antd';
import {
  BsCaretDown,
  BsChevronLeft,
  BsChevronRight,
  BsCompass,
  BsMoonStars,
  BsQuestionCircle,
  BsSun,
} from 'react-icons/bs';
import { Pop } from '../common/Pop';
import { observer } from 'mobx-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useIsPhone, useMedia } from '../../hooks/useMedia';
import { useTeams } from '../../hooks/useTeams';
import { pageAhead } from '../../services/ahead';
import { notify } from '../../services/notify';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Role, Team } from '../../types/types';
import { ROLE_NAMES, isLead } from '../../utils/permissions';
import { Avatar } from '../common/Avatar';
import { Dialogs } from '../Dialogs/Dialogs';
import { RosterDnd } from '../RosterDnd/RosterDnd';
import { ToolsPanel, hasTools } from '../ToolsPanel/ToolsPanel';
import { TourHost } from '../Tour/TourHost';
import { startTour, tourFor } from '../Tour/tours';
import { isCurrent, navFor, type NavItem } from './navigation';
import css from './Shell.module.css';

export const LegalLinks = () => (
  <nav className={css.links} aria-label="מידע משפטי">
    <Link to="/privacy">מדיניות פרטיות</Link>
    <Link to="/cookies">עוגיות</Link>
    <Link to="/accessibility">הצהרת נגישות</Link>
  </nav>
);

const Entry = ({
  item,
  team,
  path,
  close,
  row,
  text = true,
}: {
  item: NavItem;
  team: Team | undefined;
  path: string;
  close?: () => void;
  row?: boolean;
  text?: boolean;
}) => {
  const now = isCurrent(item, path);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  // The mouse that only passes over the menu asks for nothing.
  const wait = () => {
    clearTimeout(timer.current);
    if (!now) timer.current = setTimeout(() => pageAhead(item.to, team), 60);
  };
  const link = (
    <NavLink
      to={item.to}
      onPointerEnter={wait}
      onPointerLeave={() => clearTimeout(timer.current)}
      onFocus={wait}
      onClick={() => {
        item.onOpen?.();
        close?.();
      }}
      aria-label={text ? undefined : item.label}
      aria-current={now ? 'page' : undefined}
      className={`${row ? css.menuItem : css.item} ${now ? css.current : ''}`}
    >
      <span aria-hidden="true">{item.icon}</span>
      {text && <span>{item.label}</span>}
    </NavLink>
  );
  return text ? (
    link
  ) : (
    <Tooltip title={item.label} placement="right" color="var(--primary)">
      {link}
    </Tooltip>
  );
};
/** A button of the rail: the icon alone, with its name in a tooltip, or both when the rail is open. */
const RailButton = ({
  label,
  icon,
  onClick,
  tour,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  tour?: string;
}) => (
  <Tooltip title={ui.railOpen ? null : label} placement="right" color="var(--primary)">
    <button type="button" className={css.item} aria-label={label} data-tour={tour} onClick={onClick}>
      <span aria-hidden="true">{icon}</span>
      {ui.railOpen && <span>{label}</span>}
    </button>
  </Tooltip>
);

const signOut = async () => {
  try {
    await session.signOut();
  } catch (e) {
    notify.error(e);
    notify.warn('לא הצלחנו לנתק אתכם. אתם עדיין מחוברים - נסו שוב.');
  }
};

/** The roles of the person, as in the original, and under them what is not a page of the menu. */
const UserMenu = observer(({ close, phone = false }: { close?: () => void; phone?: boolean }) => {
  const me = session.me!;
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  const tour = tourFor(pathname, me);
  const choose = async (role: Role) => {
    if (role === me.role) {
      close?.();
      return;
    }
    setBusy(true);
    try {
      await session.chooseRole(role);
    } catch (e) {
      notify.error(e);
      setBusy(false);
    }
  };
  return (
    <div className={css.menu}>
      <p className={css.menuTitle}>
        {me.roles.length > 1 ? (
          <>
            <BsCaretDown aria-hidden="true" /> בחר סוג הרשאות
          </>
        ) : (
          `${me.name}, ${ROLE_NAMES[me.role]}`
        )}
      </p>
      {me.roles.length > 1 &&
        me.roles.map((r) => (
          <button
            key={r}
            type="button"
            className={css.menuItem}
            disabled={busy}
            aria-pressed={r === me.role}
            onClick={() => choose(r)}
          >
            {ROLE_NAMES[r]}
          </button>
        ))}
      <div className={css.rule} />
      {phone && (
        <button type="button" className={css.menuItem} onClick={() => ui.setDark(!ui.dark)}>
          {ui.dark ? <BsSun aria-hidden="true" /> : <BsMoonStars aria-hidden="true" />}
          {ui.dark ? 'בהיר' : 'כהה'}
        </button>
      )}
      <label className={css.menuItem}>
        <Switch size="small" checked={ui.highContrast} onChange={(v) => ui.setHighContrast(v)} />
        ניגודיות גבוהה
      </label>
      {phone && tour && (
        <button
          type="button"
          className={css.menuItem}
          onClick={() => {
            close?.();
            startTour(tour, me);
          }}
        >
          <BsCompass aria-hidden="true" />
          סיור מודרך
        </button>
      )}
      {phone && (
        <button
          type="button"
          className={css.menuItem}
          onClick={() => {
            close?.();
            ui.open({ name: 'contact' });
          }}
        >
          <BsQuestionCircle aria-hidden="true" />
          צור קשר
        </button>
      )}
      {isLead(me) && (
        <Link className={css.menuItem} to="/protected/tables" onClick={close}>
          <TableOutlined aria-hidden="true" />
          טבלאות בין-צוותיות
        </Link>
      )}
      <Link className={css.menuItem} to="/training" onClick={close}>
        <PlayCircleOutlined aria-hidden="true" />
        לומדה
      </Link>
      <Link className={css.menuItem} to="/electron" onClick={close}>
        <DownloadOutlined aria-hidden="true" />
        תצוגה יומית קטנה
      </Link>
      <Link className={css.menuItem} to="/accessibility" onClick={close}>
        <InfoCircleOutlined aria-hidden="true" />
        נגישות ופרטיות
      </Link>
      <button type="button" className={css.menuItem} onClick={signOut}>
        <LogoutOutlined aria-hidden="true" />
        התנתקות
      </button>
    </div>
  );
});

const Tools = observer(({ path }: { path: string }) => {
  const wide = useMedia('(min-width: 1200px)');
  if (!wide)
    return (
      <Drawer
        title="סינון וכלים"
        placement="left"
        open={ui.toolsOpen}
        onClose={() => ui.setTools(false)}
        width="min(360px, 92vw)"
      >
        <ToolsPanel path={path} />
      </Drawer>
    );
  const name = ui.toolsOpen ? 'סגור תפריט צד' : 'פתח תפריט צד';
  return (
    <aside className={`${css.side} ${ui.toolsOpen ? '' : css.sideClosed}`} aria-label="סינון וכלים">
      <div className={css.toggle}>
        <Tooltip title={name} placement="right" color="var(--primary)">
          <button
            type="button"
            aria-expanded={ui.toolsOpen}
            aria-label={name}
            onClick={() => ui.setTools(!ui.toolsOpen)}
          >
            {ui.toolsOpen ? <BsChevronLeft aria-hidden="true" /> : <BsChevronRight aria-hidden="true" />}
          </button>
        </Tooltip>
      </div>
      <div className={css.panel}>{ui.toolsOpen && <ToolsPanel path={path} />}</div>
    </aside>
  );
});

export const Shell = observer(() => {
  const { pathname } = useLocation();
  const { teams, team } = useTeams();
  const phone = useIsPhone();
  const me = session.me!;
  const items = navFor(me, teams);
  const first = useRef(true);
  const [userOpen, setUserOpen] = useState(false);
  useEffect(() => {
    // After moving to another page, a keyboard or a screen reader starts from its title.
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    ui.hold(null);
    ui.clearSelection();
    if (!phone) return;
    ui.setTools(false);
  }, [pathname, phone]);
  const tour = tourFor(pathname, me);
  const open = ui.railOpen;
  const wide = open ? 'צמצום התפריט' : 'הרחבת התפריט';
  return (
    <RosterDnd>
      <a className="skip-link" href="#main">
        דילוג לתוכן
      </a>
      <div className={css.shell} data-panel={ui.toolsOpen ? 'open' : 'closed'}>
        <nav className={`${css.rail} ${open ? css.railOpen : ''}`} aria-label="ראשי">
          <button
            type="button"
            className={css.logo}
            data-tour="menu-toggle"
            aria-expanded={open}
            aria-label={wide}
            title={wide}
            onClick={() => ui.setRail(!open)}
          >
            <img src="/planner-logo.png" alt="" />
            {open && <span className={css.logoText}>Planner</span>}
          </button>
          <div className={css.items}>
            {items.map((i) => (
              <Entry key={i.label} item={i} team={team} path={pathname} text={open} />
            ))}
          </div>
          <div className={css.bottom}>
            <RailButton
              label={ui.dark ? 'בהיר' : 'כהה'}
              icon={ui.dark ? <BsSun /> : <BsMoonStars />}
              onClick={() => ui.setDark(!ui.dark)}
            />
            <RailButton label="צור קשר" icon={<BsQuestionCircle />} onClick={() => ui.open({ name: 'contact' })} />
            {tour && <RailButton label="סיור מודרך" icon={<BsCompass />} onClick={() => startTour(tour, me)} />}
            <Pop
              placement="leftBottom"
              arrow={false}
              open={userOpen}
              onOpenChange={setUserOpen}
              content={<UserMenu close={() => setUserOpen(false)} />}
            >
              <button
                type="button"
                className={`${css.item} ${css.face}`}
                aria-expanded={userOpen}
                aria-label={`${me.name}, ${ROLE_NAMES[me.role]}. פתיחת תפריט המשתמש`}
                data-tour="user-menu"
              >
                <Avatar id={me.id} name={me.name} />
                {open && <span>{ROLE_NAMES[me.role]}</span>}
              </button>
            </Pop>
          </div>
        </nav>
        <div className={css.main}>
          <main id="main" data-tour="main-content">
            <Outlet />
          </main>
        </div>
        {hasTools(pathname) && <Tools path={pathname} />}
      </div>
      <nav className={css.bottomNav} aria-label="ראשי">
        {items.slice(0, 4).map((i) => (
          <Entry key={i.label} item={i} team={team} path={pathname} />
        ))}
        <button
          type="button"
          className={`${css.item} ${items.slice(4).some((i) => isCurrent(i, pathname)) ? css.current : ''}`}
          aria-expanded={ui.menuOpen}
          onClick={() => ui.setMenu(true)}
        >
          <MenuOutlined aria-hidden="true" />
          <span>עוד</span>
        </button>
      </nav>
      <Drawer title="עוד" placement="bottom" height="auto" open={ui.menuOpen} onClose={() => ui.setMenu(false)}>
        <div className={css.menu}>
          {items.slice(4).map((c) => (
            <Entry key={c.label} item={c} team={team} path={pathname} row close={() => ui.setMenu(false)} />
          ))}
        </div>
        <UserMenu phone close={() => ui.setMenu(false)} />
      </Drawer>
      <Dialogs />
      <TourHost />
      {ui.held && <HeldBar />}
    </RosterDnd>
  );
});

/** Tap instead of drag: what is held, and how to let go. */
const HeldBar = () => (
  <div className={css.held} role="status">
    <BulbOutlined aria-hidden="true" />
    <span>
      {ui.held?.type === 'person'
        ? 'נבחר עובד. בחרו משמרת בלוח כדי לשבץ אותו.'
        : 'נבחרה משמרת. בחרו יום בלוח כדי להוסיף אותה.'}
    </span>
    <Button onClick={() => ui.hold(null)}>ביטול הבחירה</Button>
  </div>
);
