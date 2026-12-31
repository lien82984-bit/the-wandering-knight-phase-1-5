import en from './en.json';
import vi from './vi.json';

export type Language = 'vi' | 'en';
export type TranslationDict = Record<string, string>;

const LANG_KEY = 'twk.lang.v1';

const DICTS: Record<Language, TranslationDict> = {
  vi,
  en,
};

const listeners = new Set<(lang: Language) => void>();

function isLanguage(value: unknown): value is Language {
  return value === 'vi' || value === 'en';
}

function loadInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // Ignore storage errors in restricted environments.
  }
  return 'vi';
}

let currentLanguage: Language = loadInitialLanguage();

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(lang: Language): Language {
  if (!isLanguage(lang)) return currentLanguage;
  currentLanguage = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Ignore storage errors.
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    const rotateEl = document.querySelector('#rotate-hint > div:last-child');
    if (rotateEl) rotateEl.textContent = t('game.rotate_hint');
  }
  for (const fn of listeners) fn(lang);
  return currentLanguage;
}

export function toggleLanguage(): Language {
  return setLanguage(currentLanguage === 'vi' ? 'en' : 'vi');
}

export function onLanguageChange(fn: (lang: Language) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key: string, params?: Record<string, string | number>): string {
  const dict = DICTS[currentLanguage];
  let template = dict[key] ?? DICTS.en[key] ?? DICTS.vi[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return template;
}

export function availableLanguages(): Array<{ code: Language; label: string }> {
  return [
    { code: 'vi', label: 'Tiếng Việt' },
    { code: 'en', label: 'English' },
  ];
}
