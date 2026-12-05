import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { documentKinds, kindLabels, opportunityDetail, publicOpportunities } from '@/lib/careers/store';
import { ActionForm, Badge, Editor, Hidden } from '../administration/forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('job.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const api = '/api/v1/car/';

export default async function Offres({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const search = await searchParams;
  const settings = iamSettings();
  if (!settings) return <main id="contenu" className="page"><p>{t('job.service_soon')}</p></main>;
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const id = field(search.id);
  if (scopeIdFormat.test(id)) {
    const data = await opportunityDetail(settings, id, actor).catch(() => null);
    if (data) {
      const { offer } = data;
      const back = '/offres?id=' + offer.id;
      return (
        <main id="contenu" className="studio">
          <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/offres">{t('job.eyebrow')}</a> › <span aria-current="page">{offer.title}</span></nav>
          <section className="studio-heading"><p className="eyebrow">{t(kindLabels[offer.kind])} · {offer.company}</p><h1>{offer.title}</h1>
            <p>{[offer.city, offer.country].filter(Boolean).join(', ')}{offer.remote ? t('job.remote_suffix') : ''}{t('job.closes_line', { at: moment(offer.closes_at) })}</p></section>
          {notice}
          <section className="studio-panel">
            <p style={{ whiteSpace: 'pre-wrap' }}>{offer.description}</p>
            {offer.criteria && <><h2>{t('common.criteria')}</h2><p style={{ whiteSpace: 'pre-wrap' }}>{offer.criteria}</p></>}
            <p className="muted">{offer.languages.length > 0 && t('job.languages_prefix', { languages: offer.languages.join(', ') })}{t('job.required_documents', { documents: offer.required_documents.map(kind => t(documentKinds[kind])).join(', ') })}
              {offer.starts_on && t('job.starts_suffix', { date: offer.starts_on })}</p>
            {offer.skills.length > 0 && <p>{offer.skills.map(skill => <Badge key={skill.id} tone="info">{skill.label}</Badge>)}</p>}
          </section>
          {!actor ? <p className="card-note"><a href="/connexion">{t('job.sign_in')}</a> {t('job.or')} <a href="/inscription">{t('job.sign_up')}</a> {t('job.to_apply')}</p> : data.own ? <p className="card-note">{t('job.own_offer')} <a href="/entreprise/recrutement">{t('rec.title')}</a>.</p> : (
            <>
              {data.mine ? <p className="card-note">{t('job.application_sent')} <a href="/carriere#candidatures">{t('car.title')}</a>.</p> : data.open ? (
                <section className="studio-panel" aria-labelledby="candidater">
                  <h2 id="candidater">{t('act.apply')}</h2>
                  <form method="post" action={api + 'apply'} encType="multipart/form-data" className="studio-form">
                    <Hidden values={{ return: back, opportunityId: offer.id }} />
                    <label>{t('job.cv_from_career')}<select name="cvVersionId" defaultValue={data.cvs[0]?.id ?? ''}><option value="">{t('job.no_cv')}</option>{data.cvs.map(cv => <option key={cv.id} value={cv.id}>{cv.title} (v{cv.version})</option>)}</select></label>
                    {offer.required_documents.map(kind => <label key={kind}>{t(documentKinds[kind])} (fichier)<input type="file" name={kind + t('job.queue')} accept=".pdf,.png,.jpg,.jpeg" /></label>)}
                    <label className="studio-wide">{t('job.cover_letter')}<textarea name="letter" rows={6} maxLength={8000} /></label>
                    <label className="studio-check studio-wide"><input type="checkbox" name="consent" required /> {t('job.consent')}</label>
                    <div className="studio-actions"><button className="action" type="submit">{t('job.send_application')}</button></div>
                  </form>
                </section>
              ) : <p className="card-note">{t('job.applications_closed')}</p>}
              <div className="studio-actions">
                <ActionForm inline action={api + (data.favorite ? 'unfavorite' : 'favorite')} back={back} hidden={{ opportunityId: offer.id }} submit={data.favorite ? t('job.unfavourite') : t('job.favourite')} />
              </div>
              <Editor summary={t('job.report_offer')}>
                <ActionForm action={api + 'report-opportunity'} back={back} hidden={{ opportunityId: offer.id }} submit={t('job.report')}>
                  <label className="studio-wide">{t('common.reason')}<input name="reason" required maxLength={2000} /></label>
                </ActionForm>
              </Editor>
            </>
          )}
        </main>
      );
    }
  }
  const filters = { q: field(search.q), kind: field(search.kind), country: field(search.country), language: field(search.language) };
  const offers = await publicOpportunities(settings, filters).catch(() => []);
  return (
    <main id="contenu" className="page">
      <section className="panel">
        <div className="panel-top"><div><h1>{t('job.title')}</h1><p className="muted">{t('job.lead')}</p></div>
          {actor && <a className="secondary" href="/carriere">{t('car.title')}</a>}</div>
        {notice}
        <form method="get" action="/offres" className="filters compact" role="search" aria-label={t('job.search')}>
          <label className="grow">{t('common.research')}<input type="search" name="q" defaultValue={filters.q} placeholder={t('job.search_hint')} /></label>
          <label>{t('common.nature')}<select name="kind" defaultValue={filters.kind}><option value="">{t('common.all_f')}</option>{Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
          <label>{t('scope.level.territory')}<input name="country" defaultValue={filters.country} maxLength={100} /></label>
          <label>{t('common.language')}<input name="language" defaultValue={filters.language} maxLength={3} placeholder="fr" /></label>
          <button className="action" type="submit">{t('common.search')}</button>
        </form>
        {offers.length === 0 ? <p>{t('job.no_offer')}</p> : (
          <ul className="program-grid">{offers.map(offer => (
            <li key={offer.id} className="program-card">
              <p className="muted">{t(kindLabels[offer.kind])} · {offer.company}</p>
              <h2><a href={'/offres?id=' + offer.id}>{offer.title}</a></h2>
              <p className="muted">{[offer.city, offer.country].filter(Boolean).join(', ')}{offer.remote ? t('job.remote_short') : ''}{t('job.until_line', { at: moment(offer.closes_at) })}</p>
              {offer.skills.length > 0 && <p>{offer.skills.slice(0, 4).map(skill => <Badge key={skill} tone="info">{skill}</Badge>)}</p>}
            </li>
          ))}</ul>
        )}
      </section>
    </main>
  );
}
