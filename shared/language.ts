export const languages = {
  en: 'English',
  pl: 'Polski',
  uk: 'Українська',
  ru: 'Русский',
} as const;

export type Language = keyof typeof languages;
export type LanguagePreference = 'auto' | Language;

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(languages, value);
}

export function clientLanguage(tag: unknown): Language | undefined {
  if (typeof tag !== 'string' || tag.length > 64 || !/^[a-z]{2}(?:-[a-z0-9]{1,8})*$/i.test(tag)) return undefined;
  const base = tag.toLowerCase().split('-')[0];
  return isLanguage(base) ? base : undefined;
}

export function acceptedLanguage(header: string | null): Language | undefined {
  return header?.split(',').map(entry => {
    const [tag, quality] = entry.trim().split(';');
    return { language: clientLanguage(tag), weight: quality === undefined ? 1 : Number(quality.trim().replace(/^q=/i, '')) };
  }).filter(entry => entry.language && entry.weight > 0 && entry.weight <= 1)
    .sort((a, b) => b.weight - a.weight)[0]?.language;
}

export function resolveLanguage(preference: LanguagePreference | undefined, fallback: Language): Language {
  return preference === 'auto' || !preference ? fallback : preference;
}
