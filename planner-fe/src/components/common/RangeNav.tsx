import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import { ui } from '../../stores/ui.store';
import { today } from '../../utils/dates';
import css from './RangeNav.module.css';

export const RangeNav = ({
  label,
  onPrevious,
  onNext,
  onToday,
  unit,
}: {
  label: string;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  unit: string;
}) => (
  <div className={css.nav} role="group" aria-label="מעבר בין תאריכים">
    <Tooltip title={`${unit} קודם`}>
      <Button
        type="text"
        icon={<RightOutlined aria-hidden="true" />}
        onClick={onPrevious}
        aria-label={`${unit} קודם`}
      />
    </Tooltip>
    <span className={`${css.navLabel} num`} aria-live="polite">
      {label}
    </span>
    <Tooltip title={`${unit} הבא`}>
      <Button type="text" icon={<LeftOutlined aria-hidden="true" />} onClick={onNext} aria-label={`${unit} הבא`} />
    </Tooltip>
    <Button onClick={onToday}>היום</Button>
  </div>
);
export const goToday = () => ui.setDate(today());
