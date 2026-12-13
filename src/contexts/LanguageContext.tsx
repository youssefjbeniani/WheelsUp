import React, { createContext, useContext, useState, useEffect } from 'react';
import { Language, translations, TranslationKeys } from '@/lib/i18n';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationKeys;
  text: (french: string, tunisian: string) => string;
  dir: 'ltr' | 'rtl';
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try { return localStorage.getItem('app-language') === 'tn' ? 'tn' : 'fr'; }
    catch { return 'fr'; }
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try { localStorage.setItem('app-language', lang); } catch { /* Keep this session's language. */ }
  };

  useEffect(() => {
    document.documentElement.dir = language === 'tn' ? 'rtl' : 'ltr';
    document.documentElement.lang = language === 'tn' ? 'ar-TN' : 'fr';
  }, [language]);

  const value: LanguageContextType = {
    language,
    setLanguage,
    t: translations[language],
    text: language === 'tn' ? tunisianText : frenchText,
    dir: language === 'tn' ? 'rtl' : 'ltr',
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

const frenchText = (french: string, _tunisian: string) => french;
const tunisianText = (_french: string, tunisian: string) => tunisian;

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
