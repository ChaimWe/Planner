import { theme, type ThemeConfig } from 'antd';

/** antd gets its colours from tokens.css, so there is one place for them. `touch`: the sizes of a finger, not of a mouse. */
export const antdTheme = (dark: boolean, touch: boolean): ThemeConfig => {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const tap = touch ? 44 : 32;
  return {
    // No cssVar: antd writes that style tag without the CSP nonce, so the browser blocks it on the built site.
    // hashed keeps the light and dark rules apart when the theme changes.
    cssVar: false,
    hashed: true,
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: v('--primary'),
      colorLink: v('--primary'),
      colorSuccess: v('--success'),
      colorWarning: v('--warning'),
      colorError: v('--danger'),
      colorInfo: v('--primary'),
      colorText: v('--text'),
      colorTextSecondary: v('--text-2'),
      colorTextDescription: v('--text-2'),
      colorTextPlaceholder: v('--text-2'),
      colorBgContainer: v('--surface'),
      colorBgElevated: dark ? v('--surface-2') : v('--surface'),
      colorBgLayout: v('--bg'),
      colorBorder: v('--line-strong'),
      colorBorderSecondary: v('--line-soft'),
      colorTextLightSolid: v('--on-primary'),
      colorPrimaryHover: v('--primary-hover'),
      fontFamily: v('--font'),
      fontSize: touch ? 16 : 14,
      fontSizeSM: touch ? 14 : 12,
      borderRadius: 6,
      borderRadiusLG: 8,
      controlHeight: tap,
      controlHeightSM: touch ? 44 : 24,
      controlHeightLG: touch ? 48 : 40,
      motionDurationFast: '0.1s',
      motionDurationMid: '0.2s',
      motionDurationSlow: '0.25s',
    },
    components: {
      Tooltip: {
        colorBgSpotlight: dark ? '#e0e0e0' : 'rgba(0,0,0,0.85)',
        colorTextLightSolid: dark ? '#1a2525' : '#ffffff',
      },
      Table: { headerBg: v('--surface-3'), headerColor: v('--text'), rowHoverBg: v('--surface-3') },
      Checkbox: { controlInteractiveSize: touch ? 20 : 16 },
    },
  };
};
