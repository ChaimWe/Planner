import { Button, ColorPicker } from 'antd';
import { useState } from 'react';
import type { Kind } from '../../types/types';
import { shiftVars } from '../../utils/color';
import { presetsFor } from './colors';
import css from './ColorField.module.css';

interface Props {
  kind: Kind;
  locked?: boolean;
  value: string;
  label: string;
  onChange?: (color: string) => void;
  /** Shows save and cancel under the colours. */ onSave?: (color: string) => void;
}
/** A small square of the colour; pressing it opens the ready colours, and under them a free choice. */
export const ColorField = ({ kind, locked = false, value, label, onChange, onSave }: Props) => {
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(false);
  const [draft, setDraft] = useState(value);
  const now = onSave ? draft : value;
  const pick = (c: string) => {
    setDraft(c);
    onChange?.(c);
  };
  return (
    <ColorPicker
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setOwn(false);
        setDraft(value);
      }}
      placement="bottomLeft"
      value={now}
      disabledAlpha
      onChange={(c) => pick(c.toHexString())}
      panelRender={(_, { components: { Picker } }) => (
        <div className={css.colorPanel}>
          {presetsFor(kind, locked).map((p) => (
            <div key={p.label + p.colors[0]} role="group" aria-label={p.label}>
              <span className={css.colorLabel}>{p.label}</span>
              <div className={css.swatches}>
                {p.colors.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    style={shiftVars(c)}
                    aria-label={`${p.label} ${i + 1}`}
                    aria-pressed={now.toLowerCase() === c.toLowerCase()}
                    onClick={() => pick(c)}
                  />
                ))}
              </div>
            </div>
          ))}
          <button type="button" className={css.own} aria-expanded={own} onClick={() => setOwn(!own)}>
            התאמה אישית {own ? '▲' : '▼'}
          </button>
          {own && <Picker />}
          {onSave && (
            <div className={css.colorSave}>
              <Button size="small" onClick={() => setOpen(false)}>
                ביטול
              </Button>
              <Button
                size="small"
                type="primary"
                onClick={() => {
                  onSave(draft);
                  setOpen(false);
                }}
              >
                שמירה
              </Button>
            </div>
          )}
        </div>
      )}
    >
      <button
        type="button"
        id={onSave ? undefined : 'shift-color'}
        className={css.swatch}
        aria-label={label}
        title={label}
      >
        <span style={shiftVars(now)} />
      </button>
    </ColorPicker>
  );
};
