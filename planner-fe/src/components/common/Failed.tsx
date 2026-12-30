import { ReloadOutlined, WarningOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { errorText } from '../../services/errors';
import { Empty } from './Empty';

export const Failed = ({ error, retry }: { error: unknown; retry?: () => void }) => (
  <div role="alert">
    <Empty
      icon={<WarningOutlined aria-hidden="true" />}
      title="לא הצלחנו לטעון את הנתונים"
      text={errorText(error)}
      action={
        retry && (
          <Button type="primary" icon={<ReloadOutlined aria-hidden="true" />} onClick={retry}>
            טעינה מחדש
          </Button>
        )
      }
    />
  </div>
);
