import { Segmented } from 'antd';
import { observer } from 'mobx-react';
import { BsCalendar, BsGrid, BsTable } from 'react-icons/bs';
import { session } from '../../stores/session.store';
import { ui, type HomeView, type Range } from '../../stores/ui.store';
import { isOverTeams } from '../../utils/permissions';
import css from './ViewPicker.module.css';

/** The view of the home page. Only whoever is over several teams has the one that adds them up; the bell in the menu opens it. */
export const homeView = (): HomeView =>
  ui.homeView === 'teams' && !isOverTeams(session.me) ? 'calendar' : ui.homeView;
const icon = {
  calendar: <BsCalendar aria-hidden="true" />,
  horizon: <BsGrid aria-hidden="true" />,
  byUser: <BsTable aria-hidden="true" />,
};
const NAMES = { calendar: 'קלנדר', horizon: 'לפי יום', byUser: 'לפי עובד' } as const;
export const ViewPicker = observer(() => (
  <div className={css.label} data-tour="home-view-toggle">
    <span>תצוגה:</span>
    <Segmented<HomeView>
      aria-label="תצוגה"
      value={homeView()}
      onChange={(v) => ui.setHomeView(v)}
      options={(Object.keys(NAMES) as (keyof typeof NAMES)[]).map((value) => ({
        value,
        label: (
          <>
            {NAMES[value]}
            {icon[value]}
          </>
        ),
      }))}
    />
  </div>
));
export const RangePicker = observer(() => (
  <div className={css.label} data-tour="home-range-toggle">
    <span>טווח:</span>
    <Segmented<Range>
      aria-label="טווח"
      value={ui.range}
      onChange={(v) => ui.setRange(v)}
      options={[
        { value: 'day', label: 'יום' },
        { value: 'week', label: 'שבוע' },
        { value: 'month', label: 'חודש' },
      ]}
    />
  </div>
));
