/** All UI texts (EN + AR), merged. Kept out of LanguageContext so that file only exports components and hooks. */
import { baseTranslations } from "./base";
import { extraTranslations } from "./extra";
import { featureTranslations } from "./features";
import { demoTranslations } from "./demo";

export const translations = { ...baseTranslations, ...extraTranslations, ...featureTranslations, ...demoTranslations };
