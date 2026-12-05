import { fill, type Key, type Values } from '@unoa/domain/i18n';

// Words handed to a client component.
//
// A page rendered on the server already knows the reader's language; a script
// running in the browser does not, and must not read the catalogue, which
// would mean shipping every string of the platform over the network. So the
// server translates the handful of strings a component needs and passes them
// down with the locale and the zone, which the browser's own `Intl` needs for
// times and numbers (REQ-I18N-002, REQ-I18N-004).

export interface Said {
  words: Record<string, string>;
  locale: string;
  timeZone: string;
  direction: 'ltr' | 'rtl';
}

export function say(said: Said) {
  return (key: Key, values?: Values) => fill(said.words[key] ?? key, values);
}

export function clock(said: Said) {
  const format = new Intl.DateTimeFormat(said.locale, { timeStyle: 'short', timeZone: said.timeZone });
  return (value: Date | string) => format.format(new Date(value));
}
