import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { companiesOverview, companyContexts, companyStates, documentKinds } from '@/lib/companies/store';
import { jobsOverview, kindLabels } from '@/lib/careers/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { moment, t } = await speak();
  return { title: t('nav.companies') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/entreprises';
const api = '/api/v1/ent/';
const decisions: Record<string, [string, Key][]> = {
  pending: [['approved', 'act.approve'], ['rejected', 'act.refuse']],
  approved: [['suspended', 'act.suspend'], ['closed', 'act.close_item']],
  suspended: [['reinstated', 'act.reinstate'], ['closed', 'act.close_item']],
};
const decisionLabels: Record<string, Key> = { approved: 'state.approved_lc', rejected: 'state.refused_lc_f', suspended: 'state.suspended_lc', reinstated: 'state.reinstated_lc', closed: 'state.closed_lc' };
const actions: Record<string, Key> = { 'company.registered': 'company.event.registered', 'company.document_added': 'company.event.document_added', 'company.updated': 'company.event.updated', 'member.added': 'company.event.member_added',
  'member.removed': 'company.event.member_removed', 'partnership.signed': 'company.event.agreement_signed', 'company.closed': 'company.event.closed' };

export default async function EntreprisesAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await companiesOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('nav.companies')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('nav.companies')}</span>}</nav>;
  if (!data) {
    const scopes = await companyContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('nav.companies')}</h1><p>{t('common.pick_institution')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_institution')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  const jobs = await jobsOverview(settings, actor, data.scope.id);
  const offerStates: Record<string, string> = { draft: t('state.draft'), review: t('firm.to_review'), published: t('state.published_f'), suspended: t('state.suspended_f'), closed: t('state.closed_f') };
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('firm.eyebrow')}</p><h1>Entreprises partenaires — {data.scope.label}</h1>
        <p>{t('firm.lead')}</p></section>
      {notice}
      <Panel title={t('firm.title')} id="entreprises">
        {data.companies.length === 0 ? <p>{t('firm.no_company')}</p> : data.companies.map(company => (
          <section key={company.id} className="studio-panel">
            <h3>{company.name}{company.parent ? t('firm.branch_of', { parent: company.parent }) : ''} <Badge tone={company.state === 'approved' ? 'ok' : company.state === 'pending' ? 'info' : 'warn'}>{t(companyStates[company.state])}</Badge></h3>
            <p className="muted">{t('firm.registration_line', { number: company.registration_number, country: company.country, name: company.representative_name, title: company.representative_title })}</p>
            <p>{t('firm.pieces_prefix')} {company.documents.length === 0 ? t('firm.none_f') : company.documents.map((doc, index) => <span key={doc.id}>{index > 0 && ' · '}{doc.purged ? t(documentKinds[doc.kind]) + t('firm.purged_suffix') : <a href={api + 'documents/' + doc.id}>{t(documentKinds[doc.kind])}</a>}</span>)}</p>
            {company.verifications.length > 0 && <p className="muted">{t('firm.history_prefix')} {company.verifications.map(row => t('firm.verification_line', { decision: t(decisionLabels[row.decision]), verifier: row.verifier, reason: row.reason ? ' (' + row.reason + ')' : '' })).join(' ; ')}</p>}
            {can.verify && decisions[company.state] && (
              <Editor summary={t('firm.verify_decide')}>
                <ActionForm action={api + 'verify'} back={back} hidden={{ companyId: company.id }} submit={t('firm.save_decision')}>
                  <label className="studio-check"><input type="checkbox" name="legalExists" /> {t('firm.legal_checked')}</label>
                  <label className="studio-check"><input type="checkbox" name="mandateOk" /> {t('firm.mandate_checked')}</label>
                  <label>{t('firm.decision')}<select name="decision">{decisions[company.state].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  <label className="studio-wide">{t('firm.reason_required')}<input name="reason" maxLength={2000} /></label>
                </ActionForm>
              </Editor>
            )}
            {can.manage && company.state === 'approved' && (
              <Editor summary={t('firm.prepare_agreement')}>
                <ActionForm action={api + 'partnerships'} back={back} hidden={{ companyId: company.id }} submit={t('firm.create_agreement')}>
                  <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={300} /></label>
                  <label>{t('common.start')}<input type="date" name="startsOn" required /></label>
                  <label>{t('common.end')}<input type="date" name="endsOn" required /></label>
                  <label className="studio-wide">{t('staff.clauses')}<textarea name="terms" required rows={6} maxLength={20000} /></label>
                </ActionForm>
              </Editor>
            )}
          </section>
        ))}
      </Panel>
      <Panel title={t('firm.agreements')} id="conventions">
        {data.partnerships.length === 0 ? <p>{t('empty.no_agreement')}</p> : (
          <Table label={t('firm.agreements_short')} head={[t('common.company'), t('common.name_of'), t('common.period'), t('common.company'), t('scope.level.institution'), '']}>
            {data.partnerships.map(deal => <tr key={deal.id}><td>{deal.company}</td><td>{deal.title}</td><td>{deal.starts_on} → {deal.ends_on}</td>
              <td>{deal.company_signed_at ? t('firm.signed_f') : t('firm.to_sign')}</td><td>{deal.institution_signed_at ? t('firm.signed_f') : t('firm.to_sign')}</td>
              <td>{can.manage && deal.state === 'draft' && !deal.institution_signed_at ? <ActionForm inline action={api + 'partnership-sign'} back={back} hidden={{ partnershipId: deal.id, party: 'institution' }} submit={t('act.sign')} /> : deal.state === 'active' ? t('state.active_f') : ''}</td></tr>)}
          </Table>
        )}
      </Panel>
      <Panel title={t('firm.reports')} id="signalements">
        {data.reports.length === 0 ? <p>{t('firm.no_report')}</p> : data.reports.map(report => (
          <div key={report.id}><p><strong>{report.company}</strong> — {report.reason} {report.state === 'closed' ? <Badge tone="muted">{t('firm.handled_with', { outcome: report.outcome ?? '' })}</Badge> : <Badge tone="warn">{t('state.open_m')}</Badge>}</p>
            {can.manage && report.state === 'open' && <ActionForm inline action={api + 'handle-report'} back={back} hidden={{ reportId: report.id }} submit={t('firm.close_report')}><label>{t('firm.outcome')}<input name="outcome" required maxLength={2000} /></label></ActionForm>}</div>
        ))}
      </Panel>
      <Panel title={t('firm.offers_moderation')} id="offres">
        {jobs.offers.length === 0 ? <p>{t('empty.no_offer')}</p> : jobs.offers.map(offer => (
          <div key={offer.id}><p><a href={'/offres?id=' + offer.id}>{offer.title}</a> — {offer.company} ({t(kindLabels[offer.kind])}) <Badge tone={offer.state === 'review' ? 'warn' : offer.state === 'published' ? 'ok' : 'muted'}>{offerStates[offer.state]}</Badge>
            {offer.risk_flags.length > 0 && <span className="muted"> · alertes : {offer.risk_flags.join(', ')}</span>}</p>
            {jobs.rights.verify && !offer.own && ['review', 'published', 'suspended'].includes(offer.state) && (
              <ActionForm inline action="/api/v1/car/moderate" back={back} hidden={{ opportunityId: offer.id }} submit={t('common.save')}>
                <select name="decision" aria-label={t('firm.decision')}>{offer.state !== 'published' && <option value="published">{t('common.publish')}</option>}{offer.state !== 'suspended' && <option value="suspended">{t('act.suspend')}</option>}</select>
                <input name="note" maxLength={2000} placeholder={t('firm.suspend_reason')} aria-label={t('common.reason')} />
              </ActionForm>
            )}</div>
        ))}
        {jobs.reports.length > 0 && <><h3>{t('firm.offer_reports')}</h3>{jobs.reports.map(report => <p key={report.id}>{report.title} — {report.reason} {report.state === 'closed' ? <Badge tone="muted">{t('firm.handled_with', { outcome: report.outcome ?? '' })}</Badge> : jobs.rights.manage
          ? <ActionForm inline action="/api/v1/car/handle-opportunity-report" back={back} hidden={{ reportId: report.id }} submit={t('act.close_item')}><input name="outcome" required maxLength={2000} placeholder={t('firm.outcome')} aria-label={t('firm.outcome')} /></ActionForm> : <Badge tone="warn">{t('state.open_m')}</Badge>}</p>)}</>}
      </Panel>
      <Panel title={t('firm.outcomes')} id="insertion">
        <p className="muted">{t('firm.small_counts_hidden')}</p>
        {jobs.statistics.length === 0 ? <p>{t('empty.no_data')}</p> : (
          <Table label={t('firm.outcomes_short')} head={[t('scope.level.territory'), t('common.nature'), t('firm.offers'), t('firm.applications'), t('firm.proposals')]}>
            {jobs.statistics.map((row, index) => <tr key={index}><td>{row.country}</td><td>{t(kindLabels[row.kind])}</td><td>{row.offers}</td><td>{row.applications ?? '< 5'}</td><td>{row.offers_made ?? '< 5'}</td></tr>)}
          </Table>
        )}
      </Panel>
      <Panel title={t('firm.activity')} id="activite">
        {data.activity.length === 0 ? <p>{t('firm.no_activity')}</p> : (
          <Table label={t('common.activity')} head={[t('common.date'), t('common.company'), t('common.person'), t('common.action'), t('firm.detail')]}>
            {data.activity.map((row, index) => <tr key={index}><td>{moment(row.created_at)}</td><td>{row.company}</td><td>{row.actor}</td><td>{t(actions[row.action]) ?? row.action}</td><td>{row.detail}</td></tr>)}
          </Table>
        )}
      </Panel>
    </main>
  );
}
