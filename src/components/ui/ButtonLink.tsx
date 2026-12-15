import { Link, type LinkProps } from 'react-router';
import { buttonClassName, type ButtonVariant } from './buttonStyles';

interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

/** Navigation that looks like a button (a real link, so long-press / open-in-new-tab work). */
export function ButtonLink({
  variant = 'primary',
  fullWidth = false,
  className = '',
  ...rest
}: ButtonLinkProps) {
  return <Link className={buttonClassName({ variant, fullWidth, className })} {...rest} />;
}
