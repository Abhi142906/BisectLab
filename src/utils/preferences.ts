export type AppTheme = 'light' | 'dark' | 'sepia';
export type FontSizeScale = 'compact' | 'default' | 'comfortable' | 'large';

export interface UserPreferences {
  theme: AppTheme;
  fontSize: FontSizeScale;
  sidebarCollapsed: boolean;
}

export const PREFERENCES_STORAGE_KEY = 'bisectlab_preferences_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  fontSize: 'default',
  sidebarCollapsed: false,
};

export interface ThemeOption {
  id: AppTheme;
  label: string;
  description: string;
  canvasSwatch: string;
  cardSwatch: string;
  accentSwatch: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'light',
    label: 'Light',
    description: 'Crisp academic daylight',
    canvasSwatch: '#f8fafc',
    cardSwatch: '#ffffff',
    accentSwatch: '#1d4ed8',
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'Low-glare midnight study',
    canvasSwatch: '#0b1120',
    cardSwatch: '#111827',
    accentSwatch: '#3b82f6',
  },
  {
    id: 'sepia',
    label: 'Sepia',
    description: 'Warm textbook reading paper',
    canvasSwatch: '#f6f1e7',
    cardSwatch: '#fffdf7',
    accentSwatch: '#9a5b13',
  },
];

export interface FontSizeOption {
  id: FontSizeScale;
  label: string;
  percentLabel: string;
  rootPx: number;
}

export const FONT_SIZE_OPTIONS: FontSizeOption[] = [
  { id: 'compact', label: 'Compact', percentLabel: '90%', rootPx: 14.5 },
  { id: 'default', label: 'Default', percentLabel: '100%', rootPx: 16 },
  { id: 'comfortable', label: 'Comfortable', percentLabel: '112%', rootPx: 18 },
  { id: 'large', label: 'Large', percentLabel: '125%', rootPx: 20 },
];

export function isValidTheme(value: unknown): value is AppTheme {
  return value === 'light' || value === 'dark' || value === 'sepia';
}

export function isValidFontSize(value: unknown): value is FontSizeScale {
  return (
    value === 'compact' ||
    value === 'default' ||
    value === 'comfortable' ||
    value === 'large'
  );
}

export function getRootFontSizePx(scale: FontSizeScale): number {
  const match = FONT_SIZE_OPTIONS.find((opt) => opt.id === scale);
  return match ? match.rootPx : 16;
}

export function normalizePreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    theme: isValidTheme(obj.theme) ? obj.theme : DEFAULT_PREFERENCES.theme,
    fontSize: isValidFontSize(obj.fontSize)
      ? obj.fontSize
      : DEFAULT_PREFERENCES.fontSize,
    sidebarCollapsed:
      typeof obj.sidebarCollapsed === 'boolean'
        ? obj.sidebarCollapsed
        : DEFAULT_PREFERENCES.sidebarCollapsed,
  };
}

export function loadPreferences(): UserPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PREFERENCES };
    }
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / sandbox blocks
  }
}

export function applyPreferencesToDocument(prefs: UserPreferences): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.classList.remove('dark', 'theme-sepia');
  if (prefs.theme === 'dark') {
    html.classList.add('dark');
  } else if (prefs.theme === 'sepia') {
    html.classList.add('theme-sepia');
  }
  html.dataset.theme = prefs.theme;
  html.dataset.fontSize = prefs.fontSize;
  html.style.fontSize = `${getRootFontSizePx(prefs.fontSize)}px`;
}
