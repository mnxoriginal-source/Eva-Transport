import { useEffect, useState, ReactNode, useCallback } from "react";
import { translations } from "@/i18n/translations";
import { LanguageContext, type Language, type TranslationKey } from "./LanguageContext";

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem("eva-lang");
    return (saved === "ar" ? "ar" : "en") as Language;
  });

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem("eva-lang", lang);
  }, []);

  // Arabic is right-to-left: the whole layout mirrors (logical CSS classes: ms-/me-, start-/end-, text-start …).
  const dir = language === "ar" ? "rtl" : "ltr";
  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [language, dir]);

  const t = useCallback((key: TranslationKey): string => {
    const entry = translations[key];
    return entry?.[language] ?? key;
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, dir }}>
      {children}
    </LanguageContext.Provider>
  );
};
