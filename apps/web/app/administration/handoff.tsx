import { Badge } from './forms';
import type { Handoff } from '@/lib/iam/handoff';
import { speak } from '@/lib/i18n/locale';

// "Next step" panel: who, one level below, must now sign in, and for what.
export async function HandoffPanel({ items, tasks }: { items: Handoff[]; tasks: { role: string; scope: string; task?: string }[] }) {
  const { t } = await speak();
  if (!items.length && !tasks.length) return null;
  return (
    <section className="studio-panel handoff" aria-labelledby="prochaines-etapes">
      <h2 id="prochaines-etapes">{t('ho.next_steps')}</h2>
      {tasks.length > 0 && <ul>{tasks.map((item, index) => <li key={index}><strong>Vous ({item.role}, {item.scope})</strong> : {item.task}.</li>)}</ul>}
      {items.length > 0 && <ul>{items.map((item, index) => (
        <li key={index}>
          {item.state === 'accepted' && <><Badge tone="ok">À faire par {item.name}</Badge> {t('ho.ask')} <strong>{item.name}</strong> ({item.role}, {item.scope}) de se connecter
            pour {item.task}.</>}
          {item.state === 'pending' && <><Badge tone="warn">{t('ho.invitation_pending')}</Badge> {t('ho.pass_to')} <strong>{item.name}</strong> son lien d’invitation
            (Utilisateurs et rôles) : une fois son accès créé, il ou elle devra {item.task}.</>}
          {(item.state === 'expired' || item.state === 'revoked') && <><Badge tone="muted">Invitation {item.state === 'expired' ? t('ho.expired_f') : t('ho.withdrawn_f')}</Badge> {item.name} ({item.role}) — créez une nouvelle invitation si besoin.</>}
        </li>
      ))}</ul>}
    </section>
  );
}
