export interface OsTheme {
  id: string;
  label: string;
  swatches: [string, string, string, string];
}

export interface DesktopSpace {
  id: string;
  num: string;
  kbd: string;
  file: string;
  title: string;
  menuDesc: string;
  paletteDesc: string;
  href?: string;
  action?: 'contact';
  position: string;
}

export const OS_THEMES: OsTheme[] = [
  { id: 'phosphore', label: 'Phosphor', swatches: ['#18130c', '#d85a22', '#e29b45', '#efe1c2'] },
  { id: 'acidule', label: 'Candy', swatches: ['#081a1e', '#faa4b5', '#82ba88', '#fff183'] },
  { id: 'sorbet', label: 'Sorbet', swatches: ['#1e0b16', '#70c1e1', '#f8b77c', '#faf4c1'] },
  { id: 'lagon', label: 'Lagoon', swatches: ['#07191c', '#398847', '#70c1e1', '#fff183'] },
  { id: 'guimauve', label: 'Marshmallow', swatches: ['#101909', '#fff183', '#c85c88', '#fdf9d0'] },
  { id: 'neon', label: 'Neon', swatches: ['#0c0907', '#faa4b5', '#0b96af', '#82ba88'] },
];

export const DESKTOP_SPACES: DesktopSpace[] = [
  {
    id: 'projects',
    num: '01',
    kbd: '1',
    file: 'projects.vol',
    title: 'Projects',
    menuDesc: 'the projects',
    paletteDesc: 'open projects',
    href: '/projects',
    position: 'top-8 left-4 sm:top-10 sm:left-10 text-left items-start',
  },
  {
    id: 'experience',
    num: '02',
    kbd: '2',
    file: 'experience.log',
    title: 'Experience',
    menuDesc: 'the résumé',
    paletteDesc: 'read résumé',
    href: '/experience',
    position: 'top-8 right-4 sm:top-10 sm:right-10 text-right items-end',
  },
  {
    id: 'profile',
    num: '03',
    kbd: '3',
    file: 'profile.sys',
    title: 'Profile',
    menuDesc: 'the profile',
    paletteDesc: 'view profile',
    href: '/profile',
    position: 'bottom-8 left-4 sm:bottom-10 sm:left-10 text-left items-start',
  },
  {
    id: 'contact',
    num: '04',
    kbd: '4',
    file: 'contact.app',
    title: 'Contact',
    menuDesc: 'write to me',
    paletteDesc: 'write to me',
    action: 'contact',
    position: 'bottom-8 right-4 sm:bottom-10 sm:right-10 text-right items-end',
  },
];
