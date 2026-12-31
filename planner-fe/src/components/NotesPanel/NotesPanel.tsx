import { FlagOutlined } from '@ant-design/icons';
import { Button, Input, Popconfirm } from 'antd';
import { observer } from 'mobx-react';
import { useEffect, useRef, useState } from 'react';
import { BsChatLeftText, BsCheckCircle, BsPencil, BsSend, BsTrash, BsXCircle } from 'react-icons/bs';
import { api, withQuery } from '../../services/api';
import { notify } from '../../services/notify';
import { notifyUndo } from '../../services/undo';
import { dataStore, useApi } from '../../stores/data.store';
import { session } from '../../stores/session.store';
import { ui } from '../../stores/ui.store';
import type { Note } from '../../types/types';
import { dayjs } from '../../utils/dates';
import { canEdit } from '../../utils/permissions';
import { Avatar } from '../common/Avatar';
import { Ready } from '../common/Ready';
import css from './NotesPanel.module.css';

export const NotesPanel = observer(
  ({ team, date, heading = true }: { team: string; date: string; heading?: boolean }) => {
    const notes = useApi<Note[]>(withQuery('/notes', { from: date, to: date, teams: [team] }), 'notes');
    const [text, setText] = useState('');
    const [editing, setEditing] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const list = useRef<HTMLUListElement>(null);
    const mayWrite = canEdit(session.me);
    const rows = notes.data ?? [];
    useEffect(() => {
      list.current?.scrollTo({ top: list.current.scrollHeight });
    }, [rows.length]);

    const run = async (work: () => Promise<unknown>) => {
      try {
        await work();
        return true;
      } catch (e) {
        notify.error(e);
        return false;
      } finally {
        dataStore.invalidate('notes');
      }
    };
    const send = async () => {
      const value = text.trim();
      if (!value || busy) return;
      setBusy(true);
      const ok = await run(() =>
        editing ? api.patch(`/notes/${editing}`, { text: value }) : api.post('/notes', { team, date, text: value }),
      );
      setBusy(false);
      if (ok) {
        setText('');
        setEditing(null);
      }
    };
    const remove = async (n: Note) => {
      if (await run(() => api.del(`/notes/${n.id}`)))
        notifyUndo('ההודעה נמחקה', () => {
          void run(() => api.post('/notes', { team, date, text: n.text }));
        });
    };

    return (
      <section className={css.panel} aria-label="הודעות היום">
        <div className={css.head}>
          {mayWrite && rows.length > 0 && (
            <Popconfirm
              title="למחוק את כל הודעות היום?"
              description="אי אפשר לשחזר אותן."
              okText="מחיקת כולן"
              okButtonProps={{ danger: true }}
              cancelText="ביטול"
              onConfirm={() => run(() => api.del(withQuery('/notes', { team, date })))}
            >
              <Button
                type="text"
                icon={<BsTrash aria-hidden="true" />}
                aria-label="מחיקת כל ההודעות"
                title="מחיקת כל ההודעות"
              />
            </Popconfirm>
          )}
          <span className={css.who}>
            {heading ? <h2>הודעות היום</h2> : <span>הודעות היום</span>}
            <Avatar id={session.me!.id} name={session.me!.name} big />
          </span>
        </div>
        <Ready of={[notes]}>
          {() =>
            !rows.length ? (
              <div className={css.none}>
                <BsChatLeftText aria-hidden="true" />
                <span>אין הודעות</span>
              </div>
            ) : (
              <ul className={css.list} ref={list}>
                {rows.map((n) => (
                  <li key={n.id} className={css.note}>
                    <p
                      className={css.text}
                      dir="auto"
                      title={`${n.authorName || 'משתמש שנמחק'}, ${dayjs(n.createdAt).format('DD/MM/YYYY HH:mm')}${n.editedAt ? ' (נערכה)' : ''}`}
                    >
                      {n.text}
                    </p>
                    <span className={css.icons}>
                      {mayWrite && (
                        <>
                          <Button
                            type="text"
                            size="small"
                            icon={<BsPencil aria-hidden="true" />}
                            aria-label="עריכת ההודעה"
                            onClick={() => {
                              setEditing(n.id);
                              setText(n.text);
                            }}
                          />
                          <Button
                            type="text"
                            size="small"
                            icon={<BsTrash aria-hidden="true" />}
                            aria-label="מחיקת ההודעה"
                            onClick={() => remove(n)}
                          />
                        </>
                      )}
                      {n.author !== session.me?.id && (
                        <Button
                          type="text"
                          size="small"
                          icon={<FlagOutlined aria-hidden="true" />}
                          aria-label="דיווח על ההודעה"
                          onClick={() => ui.open({ name: 'report', kind: 'note', target: n.id, text: n.text })}
                        />
                      )}
                    </span>
                    <span className={css.meta}>
                      {n.authorName || 'משתמש שנמחק'},{' '}
                      <span className="num">{dayjs(n.createdAt).format('DD/MM/YYYY HH:mm')}</span>
                      {n.editedAt ? ' (נערכה)' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )
          }
        </Ready>
        {mayWrite && (
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <Input.TextArea
              className={css.input}
              aria-label={editing ? 'עריכת הודעה' : 'הודעה חדשה'}
              autoSize={{ minRows: 1, maxRows: 5 }}
              maxLength={500}
              value={text}
              placeholder="כתוב את ההודעות כאן"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send();
                }
                if (e.key === 'Escape' && editing) {
                  e.stopPropagation();
                  setEditing(null);
                  setText('');
                }
              }}
            />
            {editing ? (
              <>
                <button
                  type="submit"
                  className={`${css.round} ${css.ok}`}
                  aria-label="שמירת ההודעה"
                  disabled={busy || !text.trim()}
                >
                  <BsCheckCircle aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`${css.round} ${css.cancel}`}
                  aria-label="ביטול העריכה"
                  onClick={() => {
                    setEditing(null);
                    setText('');
                  }}
                >
                  <BsXCircle aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="submit"
                className={`${css.round} ${css.send}`}
                aria-label="שליחת הודעה"
                disabled={busy || !text.trim()}
              >
                <BsSend aria-hidden="true" />
              </button>
            )}
          </form>
        )}
      </section>
    );
  },
);
