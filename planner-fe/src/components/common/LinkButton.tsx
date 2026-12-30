import { Button, type ButtonProps } from 'antd';
import { useNavigate } from 'react-router-dom';

/** A link that looks like a button: one element, so the keyboard stops on it once. */
export const LinkButton = ({ to, ...rest }: ButtonProps & { to: string }) => {
  const navigate = useNavigate();
  return (
    <Button
      {...rest}
      href={to}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        navigate(to);
      }}
    />
  );
};
