import { Button } from 'antd';
import { notify } from './notify';

let n = 0;
/** "Done" with a way back, instead of asking "are you sure" before. */
export const notifyUndo = (text: string, undo: () => void) => {
  const key = `undo-${(n += 1)}`;
  notify.open(
    key,
    <>
      {text}{' '}
      <Button
        type="link"
        onClick={() => {
          notify.close(key);
          undo();
        }}
      >
        ביטול
      </Button>
    </>,
    8,
  );
};
