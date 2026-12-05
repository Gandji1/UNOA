import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { currentSite } from '@/lib/site/store';
import { publicDecisions } from '@/lib/governance/store';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export const metadata: Metadata = { title: 'Décisions publiées' };
export const dynamic = 'force-dynamic';

const outcomes: Record<string, Key> = { adopted: 'state.adopted_f', rejected: 'state.rejected_f', noted: 'gov.decision.noted' };

export default async function Decisions() {
  const { t } = await speak();
  const settings = iamSettings();
  const site = settings ? await currentSite() : null;
  const decisions = settings && site ? await publicDecisions(settings, site.site_id).catch(() => []) : [];
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>Décisions publiées</h1>
        <p>Décisions des conseils de l’établissement rendues publiques, après signature du procès-verbal.</p>
        {decisions.length === 0 ? <p>Aucune décision publiée.</p> : (
          <ul>{decisions.map((item, index) => <li key={index}><strong>{item.council}</strong> — {item.title} ({t(outcomes[item.outcome])})
            <p>{item.summary}</p>{item.effective_on && <p className="muted">Effet : {item.effective_on}</p>}</li>)}</ul>
        )}
      </section>
    </main>
  );
}
