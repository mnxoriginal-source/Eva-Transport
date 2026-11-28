/** All UI texts (EN + AR), merged. Kept out of LanguageContext so that file only exports components and hooks. */
import { baseTranslations } from "./base";
import { extraTranslations } from "./extra";
import { featureTranslations } from "./features";
import { demoTranslations } from "./demo";
import { notificationTranslations } from "./notifications";

export const translations = { ...baseTranslations, ...extraTranslations, ...featureTranslations, ...demoTranslations, ...notificationTranslations };
