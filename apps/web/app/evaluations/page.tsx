import type { Metadata } from 'next';
import { assessmentKindKeys, learnerSpace } from '@/lib/assessments/store';
import { speak } from '@/lib/i18n/locale';
import { Crumbs, Notice } from '@/lib/i18n/ui';
import { ActionForm, Badge, Panel, Table } from '../administration/forms';
import { learner } from '../apprendre/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('assess.title') };
}

const api = '/api/v1/ass/';
const back = '/evaluations';

export default async function Evaluations({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { settings, actor } = await learner();
  const [search, { t, format }] = await Promise.all([searchParams, speak()]);
  const data = await learnerSpace(settings, actor);
  const now = Date.now();
  const when = (value: Date | string | number) => format.date(new Date(value), 'UTC', 'short');
  return (
    <main id="contenu" className="studio">
      <Crumbs t={t} trail={[{ href: '/espace', label: t('nav.my_space') }]} current={t('assess.title')} />
      <section className="studio-heading"><p className="eyebrow">{t('assess.eyebrow')}</p><h1>{t('assess.title')}</h1>
        <p>{t('assess.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message}  />
      {data.teaching.length > 0 && (
        <Panel title={t('assess.teaching')} id="cours">
          <ul className="program-grid">{data.teaching.map(item => (
            <li key={item.id} className="program-card"><p className="eyebrow">{item.label}</p><h3>{item.course}</h3>
              <p><a className="action" href={`/evaluations/gestion?offre=${item.id}`}>{t('assess.banks')}</a></p></li>
          ))}</ul>
        </Panel>
      )}
      <Panel title={t('assess.list')} id="liste">
        {data.assessments.length === 0 ? <p>{t('assess.none')}</p> : (
          <Table label={t('assess.table')}
            head={[t('assess.col.assessment'), t('assess.col.course'), t('assess.col.period'), t('assess.col.attempts'), t('common.actions')]}>
            {data.assessments.map(item => {
              const closes = new Date(item.closes_at).getTime() + (item.extra_days ?? 0) * 86_400_000;
              const open = item.state === 'published' && now >= new Date(item.opens_at).getTime() && now < closes;
              const current = item.attempts.find(attempt => attempt.state === 'in_progress');
              const used = item.attempts.length;
              const extra = [
                item.extra_minutes ? t('assess.extra_minutes', { minutes: item.extra_minutes }) : null,
                item.extra_days ? t('assess.extra_days', { days: item.extra_days }) : null,
              ].filter(Boolean).join(' ');
              return (
                <tr key={item.id}>
                  <td><strong>{item.title}</strong><br /><Badge tone="info">{t(assessmentKindKeys[item.kind] ?? 'assess.kind.quiz')}</Badge>
                    {item.team && <> <Badge tone="muted">{t('assess.team')}</Badge></>}
                    {extra ? <p className="muted">{t('assess.accommodation', { detail: extra })}</p> : null}</td>
                  <td>{item.course}<br /><span className="muted">{item.offering}</span></td>
                  <td>{when(item.opens_at)} → {when(closes)}
                    {item.duration_minutes ? <><br />{t('assess.duration', { minutes: item.duration_minutes })}</> : null}</td>
                  <td>{used} / {item.attempts_allowed}
                    <ul>{item.attempts.map(attempt => (
                      <li key={attempt.id}>
                        <a href={`/evaluations/copie?id=${attempt.id}`}>
                          {t('assess.attempt', { number: attempt.number })}{attempt.team_label ? ' · ' + attempt.team_label : ''}
                        </a>{' '}
                        {attempt.state === 'submitted'
                          ? <Badge tone="ok">{t('assess.submitted')}</Badge>
                          : <Badge tone="warn">{t('assess.in_progress')}</Badge>}
                      </li>
                    ))}</ul></td>
                  <td>{current ? <a className="action" href={`/evaluations/copie?id=${current.id}`}>{t('assess.resume')}</a>
                    : open && used < item.attempts_allowed ? (
                      <ActionForm inline action={api + 'start'} back={back} hidden={{ assessmentId: item.id }} submit={t('assess.start')}>
                        {item.team && <label>{t('assess.team_name')}<input name="teamLabel" required maxLength={120} /></label>}
                      </ActionForm>
                    ) : (
                      <span className="muted">{item.state === 'closed' || now >= closes
                        ? t('assess.closed')
                        : now < new Date(item.opens_at).getTime() ? t('assess.not_open') : t('assess.exhausted')}</span>
                    )}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>
    </main>
  );
}
