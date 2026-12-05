import type { Metadata } from 'next';
import { myResults, outcomeLabels, sessionLabels } from '@/lib/grades/store';
import { ActionForm, Badge, Panel, Table } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('res.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/grd/';
const back = '/resultats';
const appealStates: Record<string, Key> = { filed: 'appeal.examining', rejected: 'appeal.dismissed', upheld: 'appeal.upheld' };

export default async function Resultats({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await myResults(settings, actor);
  const unit = (id: string) => data.units.find(item => item.id === id);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('res.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('res.heading')}</p><h1>{t('res.title')}</h1>
        <p>{t('res.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <section className="facts"><div><span>{t('scol.credits_earned')}</span><strong>{data.credits}</strong></div><div><span>{t('res.published')}</span><strong>{data.decisions.length}</strong></div></section>
      {data.decisions.length === 0 ? <Panel title={t('res.eyebrow')} id="resultats"><p>{t('res.none')}</p></Panel> : data.decisions.map(item => {
        const open = new Date(item.appeal_until).getTime() > Date.now() && (!item.appeal || item.appeal.state !== 'filed');
        return (
          <Panel key={item.id} title={`${item.period} — ${t(sessionLabels[item.session])}`} id={'d' + item.id.slice(0, 8)}>
            <p>{t('res.published_line', { program: item.program, institution: item.institution, at: moment(item.published_at) })}{item.rectified && <> <Badge tone="info">{t('res.corrected')}</Badge></>}</p>
            <p><strong>{t(outcomeLabels[item.outcome as keyof typeof outcomeLabels])}</strong>{t('res.average_line', { average: item.average ?? '—', scale: Number(item.scale_max), credits: Number(item.credits) })}</p>
            <Table label={t('res.units_prefix') + item.period} head={[t('res.unit'), t('res.mark'), t('res.credits'), t('common.state')]}>
              {item.units.map(row => <tr key={row.unitId}><td>{unit(row.unitId)?.code} — {unit(row.unitId)?.title}</td><td>{row.mark ?? '—'}</td><td>{row.credits}</td>
                <td>{row.passed ? t('state.validated_f') : row.compensated ? t('res.compensated') : t('res.not_passed')}</td></tr>)}
            </Table>
            {item.appeal && <p>{t('res.appeal_line', { state: t(appealStates[item.appeal.state]), response: item.appeal.response ? ' — ' + item.appeal.response : '' })}</p>}
            {open ? (
              <ActionForm action={api + 'appeal'} back={back} hidden={{ decisionId: item.id }} submit={t('res.appeal')}>
                <label className="studio-wide">{t('res.appeal_reason', { until: moment(item.appeal_until) })}<textarea name="reason" required maxLength={4000} /></label>
              </ActionForm>
            ) : <p className="muted">{t('res.appeal_window', { until: moment(item.appeal_until) })}</p>}
          </Panel>
        );
      })}
      {data.decisions.length > 0 && (
        <Panel title={t('res.transcript')} id="releve">
          <p>{t('res.transcript_help')}</p>
          <p><a className="action" href={api + 'transcript'}>{t('res.download')}</a></p>
        </Panel>
      )}
    </main>
  );
}
