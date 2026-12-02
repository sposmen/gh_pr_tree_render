import { messages } from './messages.mjs';

export const languages = ['en', 'es'];
const dictionary = new Map(messages.flatMap(([en, es]) => [[en, { en, es }], [es, { en, es }]]));

export function detectLanguage(saved, preferred = []) {
  if (languages.includes(saved)) return saved;
  for (const locale of preferred) {
    const language = String(locale).toLowerCase().split(/[-_]/)[0];
    if (languages.includes(language)) return language;
  }
  return 'en';
}

export function translate(language, key, values = {}) {
  const message = dictionary.get(key);
  const text = message?.[language] ?? message?.en ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(values, name) ? String(values[name]) : match);
}
