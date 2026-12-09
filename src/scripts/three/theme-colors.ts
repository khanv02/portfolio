export interface ThemeHexColors {
  primary: number;
  rust: number;
  cream: number;
}

export function getThemeColors(): ThemeHexColors {
  const styles = getComputedStyle(document.documentElement);
  const parse = (name: string, fallback: number) => {
    const val = styles.getPropertyValue(name).trim();
    if (!val.startsWith('#')) return fallback;
    return parseInt(val.slice(1), 16);
  };
  return {
    primary: parse('--amber', 0xe69f40),
    rust: parse('--rust', 0xd95f24),
    cream: parse('--cream', 0xf5e2c0),
  };
}
