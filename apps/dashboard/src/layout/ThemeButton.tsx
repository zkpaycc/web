import { IconButton } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { useTheme } from './theme.ts';

export function ThemeButton(): ReactElement {
  const { isDark, toggle } = useTheme();
  return (
    <IconButton
      icon={isDark ? 'sun' : 'moon'}
      label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      variant="quiet"
      className="zk-utility-btn"
      onClick={toggle}
    />
  );
}
