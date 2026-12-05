import type { Metadata } from 'next';
import { companySpace, companyStates, documentKinds, memberRoles } from '@/lib/companies/store';
import { internshipStates } from '@/lib/internships/store';
import { ActionForm, Badge, Editor, Hidden, Panel, Table } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('firmme.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/ent/';
const tone = (state: string) => state === 'approved' ? 'ok' : state === 'pending' ? 'info' : state === 'suspended' ? 'warn' : 'muted';

export default async function Entreprise({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const { companies } = await companySpace(settings, actor);
  const back = '/entreprise';
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('firmme.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('common.company')}</p><h1>{t('firmme.title')}</h1>
        <p>{t('firmme.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      {companies.length === 0 && <p className="card-note">{t('firmme.no_company')} <a href="/entreprises/inscription">{t('firmme.register')}</a></p>}
      {companies.map(company => {
        const owner = company.role === 'owner';
        const open = ['pending', 'approved', 'suspended'].includes(company.state);
        const counts = { stages: company.internships.length, actifs: company.internships.filter(item => item.state === 'active').length, conventions: company.partnerships.filter(item => item.state === 'active').length };
        return (
          <section key={company.id} className="studio-panel" aria-labelledby={'c-' + company.id}>
            <div className="panel-head"><h2 id={'c-' + company.id}>{company.name} <Badge tone={tone(company.state)}>{t(companyStates[company.state])}</Badge></h2>
              <span className="muted">{company.scope}{company.role ? ' · ' + t(memberRoles[company.role]) : ''}</span></div>
            {company.decision_reason && <p className="muted">{t('firmme.reason_line', { reason: company.decision_reason })}</p>}
            <p>{t('firmme.counts', { interns: counts.stages, active: counts.actifs, agreements: counts.conventions })}</p>

            {owner && (
              <Panel title={t('firmme.documents')} id={'p-' + company.id}>
                {company.documents.length === 0 ? <p>{t('firmme.no_document')}</p> : (
                  <ul>{company.documents.map(item => <li key={item.id}>{t(documentKinds[item.kind])} — {item.purged_at ? t('firmme.purged_f') : <a href={api + 'documents/' + item.id}>{item.filename}</a>}</li>)}</ul>
                )}
                {open && (
                  <form method="post" action={api + 'documents'} encType="multipart/form-data" className="studio-inline">
                    <Hidden values={{ return: back, companyId: company.id }} />
                    <label>{t('common.nature')}<select name="kind">{Object.entries(documentKinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
                    <input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg" aria-label={t('firmme.document')} />
                    <button className="secondary" type="submit">{t('act.deposit')}</button>
                  </form>
                )}
              </Panel>
            )}

            <Panel title={t('firmme.team')} id={'e-' + company.id}>
              <ul>{company.members.map(member => <li key={member.id}>{member.name} — {t(memberRoles[member.role])}{member.job_title ? ` (${member.job_title})` : ''}
                {owner && <ActionForm inline action={api + 'remove-member'} back={back} hidden={{ companyId: company.id, memberId: member.id }} submit={t('common.remove')} confirm={t('firmme.remove_warning')} />}</li>)}</ul>
              {owner && company.state === 'approved' && (
                <Editor summary={t('firmme.add_member')}>
                  <ActionForm action={api + 'members'} back={back} hidden={{ companyId: company.id }} submit={t('common.add')}>
                    <label>{t('firmme.account_id')}<input name="login" required maxLength={120} /></label>
                    <label>{t('common.role')}<select name="role">{Object.entries(memberRoles).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
                    <label>{t('common.office')}<input name="jobTitle" maxLength={200} /></label>
                  </ActionForm>
                </Editor>
              )}
            </Panel>

            <Panel title={t('firmme.agreements')} id={'v-' + company.id}>
              {company.partnerships.length === 0 ? <p>{t('empty.no_agreement')}</p> : (
                <Table label={t('par.agreements')} head={[t('common.name_of'), t('common.period'), t('common.company'), t('scope.level.institution'), t('common.state'), '']}>
                  {company.partnerships.map(deal => <tr key={deal.id}><td>{deal.title}</td><td>{deal.starts_on} → {deal.ends_on}</td>
                    <td>{deal.company_signed_at ? t('firm.signed_f') : t('firm.to_sign')}</td><td>{deal.institution_signed_at ? t('firm.signed_f') : t('firm.to_sign')}</td>
                    <td>{deal.state === 'active' ? t('state.active_f') : deal.state === 'ended' ? t('state.ended_f') : t('firmme.being_signed')}</td>
                    <td>{owner && deal.state === 'draft' && !deal.company_signed_at && <ActionForm inline action={api + 'partnership-sign'} back={back} hidden={{ partnershipId: deal.id, party: 'company' }} submit={t('act.sign')} />}</td></tr>)}
                </Table>
              )}
            </Panel>

            <Panel title={t('firmme.students')} id={'s-' + company.id}>
              {company.internships.length === 0 ? <p>{t('firmme.no_student')}</p> : (
                <Table label={t('firmme.students')} head={[t('role.intern'), t('common.internship'), t('common.period'), t('common.state')]}>
                  {company.internships.map(item => <tr key={item.id}><td>{item.student}</td><td><a href={'/stages?id=' + item.id}>{item.title}</a></td>
                    <td>{item.starts_on} → {item.ends_on}</td><td>{t(internshipStates[item.state])}</td></tr>)}
                </Table>
              )}
            </Panel>

            {owner && open && (
              <Editor summary={t('firmme.edit_profile')}>
                <ActionForm action={api + 'update'} back={back} hidden={{ companyId: company.id }} submit={t('common.save')}>
                  <label>{t('firmme.legal_name')}<input name="name" required defaultValue={company.name} maxLength={200} /></label>
                  <label>{t('firmme.legal_form')}<input name="legalForm" defaultValue={company.legal_form ?? ''} maxLength={100} /></label>
                  <label>{t('firmme.sector')}<input name="sector" defaultValue={company.sector ?? ''} maxLength={200} /></label>
                  <label>{t('common.city')}<input name="city" defaultValue={company.city ?? ''} maxLength={200} /></label>
                  <label>{t('common.website')}<input name="website" type="url" defaultValue={company.website ?? ''} /></label>
                  <label>{t('firmme.representative_name')}<input name="representativeName" required defaultValue={company.representative_name} maxLength={200} /></label>
                  <label>{t('firmme.representative_role')}<input name="representativeTitle" required defaultValue={company.representative_title} maxLength={200} /></label>
                  <label>{t('common.email')}<input name="contactEmail" type="email" defaultValue={company.contact_email ?? ''} /></label>
                  <label>{t('common.phone')}<input name="contactPhone" defaultValue={company.contact_phone ?? ''} maxLength={40} /></label>
                  <label className="studio-wide">{t('firmme.address')}<textarea name="address" defaultValue={company.address ?? ''} rows={2} maxLength={1000} /></label>
                  <label className="studio-wide">{t('firmme.public_presentation')}<textarea name="description" defaultValue={company.description ?? ''} rows={4} maxLength={4000} /></label>
                </ActionForm>
              </Editor>
            )}
            {owner && company.state === 'approved' && (
              <Editor summary={t('firmme.add_branch')}>
                <ActionForm action={api + 'register'} back={back} hidden={{ parentId: company.id, scopeId: company.scope_id, registrationNumber: company.registration_number, country: company.country,
                  representativeName: company.representative_name, representativeTitle: company.representative_title }} submit={t('firmme.add_branch_submit')}>
                  <label>{t('firmme.branch_name')}<input name="name" required maxLength={200} /></label>
                  <label>{t('common.city')}<input name="city" maxLength={200} /></label>
                </ActionForm>
              </Editor>
            )}
            {owner && company.state !== 'closed' && (
              <Editor summary={t('firmme.close_account')}>
                <ActionForm action={api + t('state.closed_lc')} back={back} hidden={{ companyId: company.id }} submit={t('firmme.close_for_good')} confirm={t('firmme.close_warning')}>
                  <label className="studio-wide">{t('common.reason')}<input name="reason" maxLength={500} /></label>
                </ActionForm>
              </Editor>
            )}
          </section>
        );
      })}
    </main>
  );
}
