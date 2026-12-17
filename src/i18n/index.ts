import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { detectLanguage, LANGUAGE_STORAGE_KEY, type Language } from './language';
import { en } from './locales/en';
import { ja } from './locales/ja';

function readStoredLanguage(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredLanguage(language: string): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage can be unavailable (private mode, sandboxed iframe); the choice just won't persist.
  }
}

export function initI18n(): typeof i18n {
  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      ja: { translation: ja },
    },
    lng: detectLanguage(readStoredLanguage(), navigator.language),
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });

  document.documentElement.lang = i18n.language;
  i18n.on('languageChanged', (language) => {
    document.documentElement.lang = language;
    writeStoredLanguage(language);
  });

  return i18n;
}

export function setLanguage(language: Language): void {
  void i18n.changeLanguage(language);
}
