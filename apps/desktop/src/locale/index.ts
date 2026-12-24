import { readPreference } from "../appearance.ts";
import { english } from "./en.ts";

export const localePreferenceKey = "laplace.locale";
export const locales = ["pt-BR", "en"] as const;
export type Locale = (typeof locales)[number];

export function isLocale(value: unknown): value is Locale {
  return value === "pt-BR" || value === "en";
}

export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : "pt-BR";
}

// Some labels and date formatters are initialized when their module is loaded.
export const activeLocale = resolveLocale(readPreference(localePreferenceKey));

export function translate(
  locale: Locale,
  source: string,
  ...values: unknown[]
) {
  const key = source.replace(/\s+/g, " ").trim();
  const message =
    locale === "en" && Object.hasOwn(english, key) ? english[key]! : source;
  return values.length === 0
    ? message
    : message.replace(/\{(\d+)\}/g, (token, index: string) =>
        Number(index) < values.length ? String(values[Number(index)]) : token,
      );
}

export function t(source: string, ...values: unknown[]) {
  return translate(activeLocale, source, ...values);
}
