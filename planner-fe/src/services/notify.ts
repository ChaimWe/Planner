import type { App } from 'antd';
import type { MessageInstance } from 'antd/es/message/interface';
import type { ReactNode } from 'react';
import { errorText } from './errors';

let message: MessageInstance | null = null;
export const connectNotify = (m: MessageInstance) => {
  message = m;
};
/** One way to tell a person what happened. */
export const notify = {
  success: (text: ReactNode) => {
    void message?.success(text);
  },
  info: (text: ReactNode) => {
    void message?.info(text, 5);
  },
  warn: (text: ReactNode) => {
    void message?.warning(text, 5);
  },
  error: (e: unknown) => {
    void message?.error(typeof e === 'string' ? e : errorText(e), 6);
  },
  open: (key: string, content: ReactNode, seconds: number) => {
    void message?.open({ key, type: 'success', content, duration: seconds });
  },
  close: (key: string) => message?.destroy(key),
};
type Modals = ReturnType<typeof App.useApp>['modal'];
let modal: Modals | null = null;
export const connectModal = (m: Modals) => {
  modal = m;
};
/** Only for what cannot be undone. Everything else happens at once and offers an undo. */
export const confirm = (title: string, content: string, okText: string) =>
  new Promise<boolean>((resolve) => {
    modal?.confirm({
      title,
      content,
      okText,
      okButtonProps: { danger: true },
      cancelText: 'ביטול',
      autoFocusButton: 'cancel',
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
