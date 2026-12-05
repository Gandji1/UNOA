import type { Metadata } from 'next';
import { establishments } from '@/lib/companies/store';
import { currentSite } from '@/lib/site/store';
import { ActionForm } from '../../administration/forms';
import { learner } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('reg.title') };
}
export const dynamic = 'force-dynamic';

type Search = { error?: string; message?: string };

export default async function Inscription({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings } = await learner();
  const search = await searchParams;
  const site = await currentSite();
  const places = await establishments(settings);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/entreprises">{t('nav.companies')}</a> › <span aria-current="page">{t('company.event.registered')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('common.company')}</p><h1>{t('firmme.register')}</h1>
        <p>{t('reg.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <ActionForm action="/api/v1/ent/register" back="/entreprise" submit={t('reg.submit')}>
        <label>{t('reg.partner_institution')}<select name="scopeId" defaultValue={site?.scope_id}>{places.map(place => <option key={place.id} value={place.id}>{place.label}</option>)}</select></label>
        <label>{t('firmme.legal_name')}<input name="name" required maxLength={200} /></label>
        <label>{t('firmme.legal_form')}<input name="legalForm" maxLength={100} placeholder={t('firmme.legal_form_hint')} /></label>
        <label>{t('reg.registration_number')}<input name="registrationNumber" required maxLength={80} /></label>
        <label>{t('reg.registration_country')}<input name="country" required maxLength={100} /></label>
        <label>{t('reg.sector')}<input name="sector" maxLength={200} /></label>
        <label>{t('common.city')}<input name="city" maxLength={200} /></label>
        <label>{t('common.website')}<input name="website" type="url" placeholder="https://" /></label>
        <label>{t('firmme.representative_name')}<input name="representativeName" required maxLength={200} /></label>
        <label>{t('firmme.representative_role')}<input name="representativeTitle" required maxLength={200} /></label>
        <label>{t('me.contact_email')}<input name="contactEmail" type="email" maxLength={254} /></label>
        <label>{t('common.phone')}<input name="contactPhone" maxLength={40} /></label>
        <label className="studio-wide">{t('firmme.address')}<textarea name="address" maxLength={1000} rows={2} /></label>
        <label className="studio-wide">{t('firmme.public_presentation')}<textarea name="description" maxLength={4000} rows={4} /></label>
      </ActionForm>
    </main>
  );
}
