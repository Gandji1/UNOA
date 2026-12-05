import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { scopeIdFormat } from '@/lib/iam/settings';
import { classList } from '@/lib/teachers/studio';
import { Badge, Panel, Table } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('cls.title') };
}
export const dynamic = 'force-dynamic';

type Search = { offering?: string; error?: string; message?: string };

export default async function Classe({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  if (!scopeIdFormat.test(search.offering ?? '')) notFound();
  const data = await classList(settings, actor, search.offering!).catch(refusedAs(null));
  if (!data) return <main id="contenu" className="studio"><p className="card-note">{t('cls.reserved')}</p></main>;
  const { offering, learners } = data;
  const behind = learners.filter(item => item.done < offering.lessons / 2).length;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/enseignement">{t('teach.title')}</a> › <span aria-current="page">{offering.label}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{offering.course}</p><h1>Mes étudiants — {offering.label}</h1>
        <p>{learners.length} étudiant(s) · {offering.lessons} leçon(s) au programme · {behind} en retard de plus de la moitié du cours.</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title={t('cls.individual')} id="suivi">
        {learners.length === 0 ? <p>{t('cls.no_student')}</p> : (
          <Table label={t('role.students')} head={[t('role.student'), t('cls.lessons_done'), t('cls.last_activity'), t('cls.papers_handed'), t('cls.papers_marked'), '']}>
            {learners.map(item => {
              const share = offering.lessons ? Math.round(item.done / offering.lessons * 100) : 0;
              return (
                <tr key={item.account_id}><td>{item.name ?? t('role.student')}</td>
                  <td>{item.done} / {offering.lessons} <Badge tone={share >= 80 ? 'ok' : share >= 40 ? 'info' : 'warn'}>{share} %</Badge></td>
                  <td>{moment(item.last_seen)}</td><td>{item.submitted}</td><td>{item.marked}</td>
                  <td>{item.submitted > item.marked && <Badge tone="warn">{t('cls.paper_to_mark')}</Badge>}</td></tr>
              );
            })}
          </Table>
        )}
      </Panel>
      <p className="studio-help"><a href={`/apprendre/${offering.id}`}>{t('cls.open_cohort')}</a> · <a href={`/evaluations/gestion?offering=${offering.id}`}>{t('cls.mark_papers')}</a></p>
    </main>
  );
}
