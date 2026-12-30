import { Select } from 'antd';
import { observer } from 'mobx-react';
import { BsPeople } from 'react-icons/bs';
import { TOUCH, useMedia } from '../../hooks/useMedia';
import { useTeams } from '../../hooks/useTeams';
import { ui } from '../../stores/ui.store';
import css from './TeamPicker.module.css';

export const TeamPicker = observer(({ id = 'team-picker' }: { id?: string }) => {
  const { teams, team, loading } = useTeams();
  const touch = useMedia(TOUCH);
  return (
    <div className={css.box} data-tour="select-team">
      <BsPeople aria-hidden="true" />
      {teams.length === 1 ? (
        <strong>{team?.name}</strong>
      ) : (
        <Select
          id={id}
          aria-label="צוות"
          size={touch ? 'middle' : 'small'}
          variant="borderless"
          showSearch
          optionFilterProp="label"
          loading={loading}
          value={team?.id}
          onChange={(v) => ui.setTeam(v)}
          options={teams.map((t) => ({ value: t.id, label: t.name }))}
          notFoundContent="לא נמצא צוות בשם הזה"
        />
      )}
    </div>
  );
});
