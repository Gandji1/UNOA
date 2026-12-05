import type { Metadata } from 'next';
import { applicationStates, careerSpace, declaredLevels, kindLabels, levelLabels, portfolioKinds } from '@/lib/careers/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('car.title') };
}
export const dynamic = 'force-dynamic';

const api = '/api/v1/car/';
const back = '/carriere';
const resources: Record<string, Key> = { profile: 'car.resource.profile', application: 'car.resource.application', document: 'mode.document', cv: 'doc.cv' };
const modes: Record<string, Key> = { onsite: 'mode.on_site', online: 'mode.online', phone: 'mode.phone' };
const tones: Record<string, 'ok' | 'info' | 'muted' | 'warn'> = { certified: 'ok', validated: 'ok', assessed: 'info', taught: 'muted', declared: 'warn' };

export default async function Carriere({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await careerSpace(settings, actor);
  const profile = data.profile;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('car.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('car.eyebrow')}</p><h1>{t('car.title')}</h1>
        <p>{t('car.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />

      {data.suggestions.length > 0 && (
        <Panel title={t('car.suggested_offers')} id="suggestions">
          <ul>{data.suggestions.map(item => <li key={item.id}><a href={'/offres?id=' + item.id}>{item.title}</a> — {item.company} ({t(kindLabels[item.kind])}) <span className="muted">{t('car.why_prefix', { reasons: item.reasons.join(', ') })}</span></li>)}</ul>
        </Panel>
      )}

      <Panel title={t('car.profile')} id="profil">
        <ActionForm action={api + 'profile'} back={back} submit={t('car.save_profile')}>
          <label className="studio-wide">{t('common.title')}<input name="headline" defaultValue={profile?.headline ?? ''} maxLength={200} placeholder={t('car.headline_hint')} /></label>
          <label>{t('scope.level.territory')}<input name="country" defaultValue={profile?.country ?? ''} maxLength={100} /></label>
          <label>{t('car.languages_label')}<input name="languages" defaultValue={profile?.languages.join(', ') ?? ''} /></label>
          <label>{t('car.availability')}<input name="availability" defaultValue={profile?.availability ?? ''} maxLength={300} /></label>
          <label className="studio-check"><input type="checkbox" name="openToOffers" defaultChecked={profile?.open_to_offers} /> {t('car.open_to_offers')}</label>
          <label className="studio-wide">{t('car.presentation')}<textarea name="summary" defaultValue={profile?.summary ?? ''} rows={4} maxLength={4000} /></label>
        </ActionForm>
      </Panel>

      <Panel title={t('car.my_skills')} id="competences">
        <p className="muted">{t('car.skills_help')}</p>
        {data.skills.length === 0 ? <p>{t('car.no_skill')}</p> : (
          <Table label={t('car.attested_skills')} head={[t('car.skill'), t('common.level'), t('common.evidence')]}>
            {data.skills.map(skill => <tr key={skill.competency_id}><td>{skill.label}</td><td><Badge tone={tones[skill.level]}>{t(levelLabels[skill.level])}</Badge></td><td>{skill.evidence}</td></tr>)}
          </Table>
        )}
        {data.declared.length > 0 && <ul>{data.declared.map(skill => <li key={skill.id}>{skill.label} — {t(declaredLevels[skill.level])} <Badge tone="warn">{t('car.declared_f')}</Badge>
          <ActionForm inline action={api + 'undeclare'} back={back} hidden={{ skillId: skill.id }} submit={t('common.remove')} /></li>)}</ul>}
        <Editor summary={t('car.declare_skill')}>
          <ActionForm action={api + 'declare'} back={back} submit={t('common.add')}>
            <label>{t('car.from_framework')}<select name="competencyId" defaultValue=""><option value="">—</option>{data.competencies.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <label>{t('car.or_free')}<input name="label" maxLength={200} /></label>
            <label>{t('common.level')}<select name="level">{Object.entries(declaredLevels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
          </ActionForm>
        </Editor>
      </Panel>

      <Panel title={t('car.portfolio')} id="portfolio">
        {data.portfolio.length === 0 ? <p>{t('car.no_item')}</p> : data.portfolio.map(item => (
          <div key={item.id} className="studio-panel">
            <h3>{t(portfolioKinds[item.kind])} — {item.title}{item.organisation ? ', ' + item.organisation : ''} {item.verified ? <Badge tone="ok">{t('car.verified')}</Badge> : <Badge tone="warn">{t('car.not_verified')}</Badge>} {item.shared ? <Badge tone="info">{t('car.shared')}</Badge> : <Badge tone="muted">{t('car.private')}</Badge>}</h3>
            {(item.starts_on || item.ends_on) && <p className="muted">{item.starts_on ?? '…'} → {item.ends_on ?? t('car.still_running')}</p>}
            {item.description && <p>{item.description}</p>}
            <div className="studio-actions">
              <ActionForm inline action={api + 'portfolio-share'} back={back} hidden={{ itemId: item.id, shared: item.shared ? '' : 'on' }} submit={item.shared ? t('car.make_private') : t('car.share_with_companies')} />
              <ActionForm inline action={api + 'portfolio-remove'} back={back} hidden={{ itemId: item.id }} submit={t('common.delete')} confirm={t('car.remove_item_warning')} />
            </div>
          </div>
        ))}
        <Editor summary={t('car.add_item')}>
          <ActionForm action={api + 'portfolio'} back={back} submit={t('common.add')}>
            <label>{t('common.nature')}<select name="kind">{Object.entries(portfolioKinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
            <label>{t('common.name_of')}<input name="title" required maxLength={300} /></label>
            <label>{t('common.organisation')}<input name="organisation" maxLength={300} /></label>
            <label>{t('common.start')}<input type="date" name="startsOn" /></label>
            <label>{t('common.end')}<input type="date" name="endsOn" /></label>
            <label>{t('common.link')}<input name="url" type="url" placeholder="https://" /></label>
            <label className="studio-check"><input type="checkbox" name="shared" /> {t('car.share_check')}</label>
            <label className="studio-wide">{t('common.description')}<textarea name="description" rows={3} maxLength={4000} /></label>
          </ActionForm>
        </Editor>
      </Panel>

      <Panel title={t('car.my_cvs')} id="cv">
        {data.cvs.length === 0 ? <p>{t('car.no_cv')}</p> : <ul>{data.cvs.map(cv => <li key={cv.id}><a href={api + 'cvs/' + cv.id}>{t('car.cv_line', { title: cv.title, version: cv.version })}</a> <span className="muted">{moment(cv.created_at)}</span></li>)}</ul>}
        <ActionForm inline action={api + 'cv'} back={back} submit={t('car.generate_cv')}>
          <label>{t('common.name_of')}<input name="title" required maxLength={200} defaultValue="CV" /></label>
        </ActionForm>
        <p><a href={api + 'export'}>{t('car.export')}</a></p>
      </Panel>

      <Panel title={t('car.my_applications')} id="candidatures">
        {data.applications.length === 0 ? <p>{t('empty.no_application')} <a href="/offres">{t('car.see_offers')}</a></p> : data.applications.map(item => (
          <div key={item.id} className="studio-panel">
            <h3>{item.title} — {item.company} <Badge tone={item.state === 'offer' ? 'ok' : item.state === 'rejected' || item.state === 'withdrawn' ? 'muted' : 'info'}>{t(applicationStates[item.state])}</Badge></h3>
            <p className="muted">{item.events.map(event => t('car.event_line', { state: t(applicationStates[event.state]), at: moment(event.at), note: event.note ? ' (' + event.note + ')' : '' })).join(' → ')}</p>
            {item.interviews.map(interview => <p key={interview.id}>{t('car.interview_line', { mode: t(modes[interview.mode]), at: moment(interview.starts_at), place: interview.place ? ' — ' + interview.place : '', state: interview.state === 'proposed' ? t('car.to_confirm') : interview.state === 'confirmed' ? t('car.confirmed') : t('car.cancelled') })}
              {interview.state === 'proposed' && <ActionForm inline action={api + 'confirm-interview'} back={back} hidden={{ interviewId: interview.id }} submit={t('car.confirm')} />}</p>)}
            {!['withdrawn', 'rejected'].includes(item.state) && <ActionForm inline action={api + 'withdraw'} back={back} hidden={{ applicationId: item.id }} submit={t('car.withdraw')} confirm={t('car.withdraw_warning')} />}
          </div>
        ))}
      </Panel>

      <Panel title={t('car.favourites_alerts')} id="alertes">
        {data.favorites.length > 0 && <ul>{data.favorites.map(item => <li key={item.id}><a href={'/offres?id=' + item.id}>{item.title}</a> — {item.company}</li>)}</ul>}
        {data.alerts.length === 0 ? <p>{t('car.no_alert')}</p> : <ul>{data.alerts.map(item => <li key={item.id}>{item.label} <span className="muted">({[item.kind && t(kindLabels[item.kind]), item.country, item.language, item.keywords].filter(Boolean).join(' · ') || t('car.all_offers')})</span>
          <ActionForm inline action={api + 'alert-remove'} back={back} hidden={{ alertId: item.id }} submit={t('common.delete')} /></li>)}</ul>}
        <Editor summary={t('car.create_alert')}>
          <ActionForm action={api + 'alert'} back={back} submit={t('car.create_alert_submit')}>
            <label>{t('common.name')}<input name="label" required maxLength={200} /></label>
            <label>{t('common.nature')}<select name="kind" defaultValue=""><option value="">{t('common.all_f')}</option>{Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
            <label>{t('scope.level.territory')}<input name="country" maxLength={100} /></label>
            <label>{t('common.language')}<input name="language" maxLength={3} placeholder="fr" /></label>
            <label>{t('car.keywords')}<input name="keywords" maxLength={200} /></label>
          </ActionForm>
        </Editor>
      </Panel>

      <Panel title={t('car.company_sharing')} id="partage">
        <p className="muted">{t('car.sharing_help')}</p>
        {data.consents.length > 0 && <ul>{data.consents.map(item => <li key={item.id}>{t('car.consent_line', { company: item.company, at: moment(item.granted_at), revoked: item.revoked_at ? t('car.consent_revoked', { at: moment(item.revoked_at) }) : '' })}
          {!item.revoked_at && <ActionForm inline action={api + 'revoke'} back={back} hidden={{ consentId: item.id }} submit={t('act.revoke')} />}</li>)}</ul>}
        {data.companies.length > 0 && (
          <ActionForm inline action={api + 'consent'} back={back} submit={t('act.authorise')}>
            <label>{t('common.company')}<select name="companyId">{data.companies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="studio-check"><input type="checkbox" name="agree" required /> {t('car.allow_company')}</label>
          </ActionForm>
        )}
        <h3>{t('car.readings')}</h3>
        {data.access.length === 0 ? <p>{t('car.no_reading')}</p> : <ul>{data.access.map((row, index) => <li key={index}>{t('car.reading_line', { at: moment(row.created_at), recruiter: row.recruiter, company: row.company, resource: t(resources[row.resource]) })}</li>)}</ul>}
      </Panel>
    </main>
  );
}
