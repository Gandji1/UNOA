import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { scopeIdFormat } from '@/lib/iam/settings';
import { classList } from '@/lib/teachers/studio';
import { Badge, Panel, Table } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export const metadata: Metadata = { title: 'Mes étudiants' };
export const dynamic = 'force-dynamic';

type Search = { offering?: string; error?: string; message?: string };
const when = (value: Date | null) => value ? new Date(value).toLocaleDateString('fr-FR') : '—';

export default async function Classe({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  if (!scopeIdFormat.test(search.offering ?? '')) notFound();
  const data = await classList(settings, actor, search.offering!).catch(refusedAs(null));
  if (!data) return <main id="contenu" className="studio"><p className="card-note">Liste réservée à l’équipe pédagogique de cette promotion.</p></main>;
  const { offering, learners } = data;
  const behind = learners.filter(item => item.done < offering.lessons / 2).length;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/enseignement">Studio enseignant</a> › <span aria-current="page">{offering.label}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{offering.course}</p><h1>Mes étudiants — {offering.label}</h1>
        <p>{learners.length} étudiant(s) · {offering.lessons} leçon(s) au programme · {behind} en retard de plus de la moitié du cours.</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title="Suivi individuel" id="suivi">
        {learners.length === 0 ? <p>Aucun étudiant inscrit.</p> : (
          <Table label={t('role.students')} head={[t('role.student'), 'Leçons terminées', 'Dernière activité', 'Copies rendues', 'Copies corrigées', '']}>
            {learners.map(item => {
              const share = offering.lessons ? Math.round(item.done / offering.lessons * 100) : 0;
              return (
                <tr key={item.account_id}><td>{item.name ?? t('role.student')}</td>
                  <td>{item.done} / {offering.lessons} <Badge tone={share >= 80 ? 'ok' : share >= 40 ? 'info' : 'warn'}>{share} %</Badge></td>
                  <td>{when(item.last_seen)}</td><td>{item.submitted}</td><td>{item.marked}</td>
                  <td>{item.submitted > item.marked && <Badge tone="warn">copie à corriger</Badge>}</td></tr>
              );
            })}
          </Table>
        )}
      </Panel>
      <p className="studio-help"><a href={`/apprendre/${offering.id}`}>Ouvrir la promotion</a> · <a href={`/evaluations/gestion?offering=${offering.id}`}>Corriger les copies</a></p>
    </main>
  );
}
