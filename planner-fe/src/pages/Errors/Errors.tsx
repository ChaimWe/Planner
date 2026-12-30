import { Button, Result } from 'antd';
import { LinkButton } from '../../components/common/LinkButton';
import { useEffect, type ReactNode } from 'react';
import css from './Errors.module.css';

const Message = ({
  code,
  title,
  text,
  action,
}: {
  code: '403' | '404' | '500';
  title: string;
  text: string;
  action: ReactNode;
}) => {
  useEffect(() => {
    document.title = `${title} - Planner`;
  }, [title]);
  return (
    <main className={css.center}>
      <Result
        status={code}
        title={
          <h1>
            <span aria-hidden="true">{code}</span>
            <span className="sr-only">{title}</span>
          </h1>
        }
        subTitle={
          <>
            <strong>{title}</strong>
            <br />
            {text}
          </>
        }
        extra={action}
      />
    </main>
  );
};
const home = (
  <LinkButton to="/" type="primary">
    חזרה לדף הבית
  </LinkButton>
);
export const NotFound = () => (
  <Message code="404" title="הדף לא נמצא" text="הכתובת לא קיימת, או שהדף הועבר." action={home} />
);
export const NotAllowed = () => (
  <Message
    code="403"
    title="אין לכם הרשאה לדף הזה"
    text="אם לדעתכם זו טעות, פנו לראש הצוות. אם יש לכם כמה הרשאות, אפשר להחליף אותן בתפריט האישי."
    action={home}
  />
);
/** Goes back to the page by itself once the server answers again. */
export const ServerError = () => {
  useEffect(() => {
    const t = setInterval(() => {
      fetch('/api/me', { headers: { 'X-Planner': '1' } }).then(
        (r) => {
          if (r.status < 500) window.location.assign('/');
        },
        () => {
          /* still down */
        },
      );
    }, 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <Message
      code="500"
      title="משהו השתבש אצלנו"
      text="הדף לא נטען. בודקים שוב כל כמה שניות, והאתר ייפתח לבד כשהשרת יחזור."
      action={
        <Button type="primary" onClick={() => window.location.assign('/')}>
          ניסיון נוסף
        </Button>
      }
    />
  );
};
