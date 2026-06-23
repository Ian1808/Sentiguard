import React, { createContext, useContext, useState } from 'react';
import { translations } from './translations';
import IncompleteTranslationModal from '../components/IncompleteTranslationModal';

const LanguageContext = createContext({ language: 'en', setLanguage: () => {}, t: (k) => k });

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try { return localStorage.getItem('sg_language') || 'en'; } catch { return 'en'; }
  });
  const [showIncompleteNotice, setShowIncompleteNotice] = useState(false);

  const setLanguage = (lang) => {
    setLanguageState(lang);
    try { localStorage.setItem('sg_language', lang); } catch {}
    // Only nag the FIRST time within a switch action, not on every page
    // load while already set to 'ms' — that would get old fast.
    if (lang === 'ms') setShowIncompleteNotice(true);
  };

  const t = (key) => translations[language]?.[key] ?? translations.en[key] ?? key;

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
      {showIncompleteNotice && (
        <IncompleteTranslationModal onClose={() => setShowIncompleteNotice(false)} />
      )}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);
