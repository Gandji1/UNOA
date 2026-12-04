import type { ReactNode } from 'react';
import type { Key, Translator } from '@unoa/domain/i18n';

// Interface pieces that carry words, in the language of the person reading.
// They take the translator rather than reaching for it themselves, so a server
// component renders them without a second database read.

export function Notice({ error, message, t }: { error?: string; message?: string; t: Translator['t'] }) {
  if (error) {
    const key = ('error.' + error) as Key;
    const text = t(key);
    return <p className="studio-notice" role="alert">{text === key ? t('error.unknown') : text}</p>;
  }
  if (message === 'saved') return <p className="studio-notice success" role="status">{t('common.saved')}</p>;
  return null;
}

export function Crumbs({ t, trail, current }: {
  t: Translator['t']; trail: { href: string; label: string }[]; current: string;
}) {
  return (
    <nav aria-label={t('common.breadcrumb')} className="crumbs">
      {trail.map(step => <span key={step.href}><a href={step.href}>{step.label}</a>{' › '}</span>)}
      <span aria-current="page">{current}</span>
    </nav>
  );
}

// A labelled control, with its explanation attached to the field itself so a
// screen reader announces it (the convention of the studio forms).
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label>{label}{children}{hint && <small className="studio-help">{hint}</small>}</label>
  );
}
