import { createContext, useContext } from "react";
import { translations } from "@/i18n/translations";

export type Language = "en" | "ar";

export type TranslationKey = keyof typeof translations;

export interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
  dir: "ltr" | "rtl";
}

export const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const defaultContext: LanguageContextType = {
  language: "en",
  setLanguage: () => {},
  t: (key: TranslationKey) => translations[key]?.en ?? key,
  dir: "ltr" as const,
};

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  return ctx ?? defaultContext;
};
