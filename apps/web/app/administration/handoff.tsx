import { Badge } from './forms';
import type { Handoff } from '@/lib/iam/handoff';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

// "Next step" panel: who, one level below, must now sign in, and for what.
export async function HandoffPanel({ items, tasks }: { items: Handoff[]; tasks: { role: string; scope: string; task?: Key }[] }) {
  const { t } = await speak();
  if (!items.length && !tasks.length) return null;
  return (
    <section className="studio-panel handoff" aria-labelledby="prochaines-etapes">
      <h2 id="prochaines-etapes">{t('ho.next_steps')}</h2>
      {tasks.length > 0 && <ul>{tasks.map((item, index) => (
        <li key={index}><strong>{t('ho.you', { role: item.role, scope: item.scope })}</strong> : {item.task && t(item.task)}.</li>
      ))}</ul>}
      {items.length > 0 && <ul>{items.map((item, index) => (
        <li key={index}>
          {item.state === 'accepted' && <><Badge tone="ok">{t('ho.for_person', { name: item.name ?? '' })}</Badge>{' '}
            {t('ho.ask')} <strong>{item.name}</strong> ({item.role}, {item.scope}) {t('ho.to_sign_in')} {t(item.task)}.</>}
          {item.state === 'pending' && <><Badge tone="warn">{t('ho.invitation_pending')}</Badge> {t('ho.pass_to')} <strong>{item.name}</strong>{' '}
            {t('ho.invitation_link')} {t(item.task)}.</>}
          {(item.state === 'expired' || item.state === 'revoked') && <><Badge tone="muted">{t('ho.invitation')} {item.state === 'expired' ? t('ho.expired_f') : t('ho.withdrawn_f')}</Badge>{' '}
            {item.name} ({item.role}) — {t('ho.invite_again')}</>}
        </li>
      ))}</ul>}
    </section>
  );
}
