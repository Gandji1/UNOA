import type { Metadata } from 'next';
import { meetingDetails, myCouncils } from '@/lib/governance/store';
import { scopeIdFormat } from '@/lib/iam/settings';
import { Problem } from '@/lib/shared/validation';
import { Badge } from '../administration/forms';
import { MeetingView } from '../administration/gouvernance/meeting';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('cou.title') };
}
export const dynamic = 'force-dynamic';

const offices: Record<string, Key> = { chair: 'office.chair', secretary: 'office.secretary', member: 'common.member', guest: 'office.guest' };

export default async function Conseils({ searchParams }: { searchParams: Promise<{ seance?: string; error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={search.error} message={search.message} />;
  if (search.seance && scopeIdFormat.test(search.seance)) {
    const data = await meetingDetails(settings, actor, search.seance).catch(error => { if (error instanceof Problem) return null; throw error; });
    return (
      <main id="contenu" className="studio">
        <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/conseils">{t('cou.title')}</a> › <span aria-current="page">{t('common.sitting')}</span></nav>
        {notice}
        {data ? <MeetingView data={data} back={`/conseils?seance=${search.seance}`} /> : <p>{t('cou.forbidden')}</p>}
      </main>
    );
  }
  const councils = await myCouncils(settings, actor);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('cou.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('cou.eyebrow')}</p><h1>{t('cou.title')}</h1>
        <p>{t('cou.lead')}</p></section>
      {notice}
      {councils.length === 0 ? <p className="card-note">{t('cou.no_council')}</p> : (
        <ul className="program-grid">{councils.map(item => (
          <li key={item.council_id} className="program-card"><p className="eyebrow">{item.scope_label} · {t(offices[item.office])}{item.voting ? '' : t('cou.without_vote')}</p>
            <h2>{item.name}</h2>
            {item.next_meeting ? <p><a href={`/conseils?seance=${item.next_meeting}`}>{item.next_title}</a> — {moment(item.next_at)}</p> : <p className="muted">{t('cou.no_meeting')}</p>}
            {item.next_meeting && <Badge tone="info">{t('cou.summons')}</Badge>}
          </li>
        ))}</ul>
      )}
    </main>
  );
}
