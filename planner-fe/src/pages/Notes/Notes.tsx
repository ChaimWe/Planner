import { observer } from 'mobx-react';
import { Empty } from '../../components/common/Empty';
import { PageHeader } from '../../components/common/PageHeader';
import { Panel } from '../../components/common/Panel';
import { RangeNav, goToday } from '../../components/common/RangeNav';
import { Ready } from '../../components/common/Ready';
import { TeamPicker } from '../../components/common/TeamPicker';
import { NotesPanel } from '../../components/NotesPanel/NotesPanel';
import { useTeams } from '../../hooks/useTeams';
import { ui } from '../../stores/ui.store';
import { addDays, daysFrom, fmtDay, fmtRange, weekStart } from '../../utils/dates';
import css from './Notes.module.css';

/** The week's messages of a team, all together. */
export const Notes = observer(() => {
  const { team, ...state } = useTeams();
  const from = weekStart(ui.date);
  return (
    <>
      <PageHeader title="הודעות הצוות" subtitle={team?.name}>
        <RangeNav
          label={fmtRange(from, addDays(from, 6))}
          unit="שבוע"
          onPrevious={() => ui.setDate(addDays(ui.date, -7))}
          onNext={() => ui.setDate(addDays(ui.date, 7))}
          onToday={goToday}
        />
      </PageHeader>
      <div className={css.picker}>
        <TeamPicker />
      </div>
      <Ready of={[state]}>
        {() =>
          team ? (
            <div className={css.days}>
              {daysFrom(from, 7).map((d) => (
                <Panel key={d}>
                  <h2>{fmtDay(d)}</h2>
                  <NotesPanel team={team.id} date={d} heading={false} />
                </Panel>
              ))}
            </div>
          ) : (
            <Empty title="אין לכם עדיין צוות" />
          )
        }
      </Ready>
    </>
  );
});
