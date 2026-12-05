import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { iamSettings } from '@/lib/iam/settings';
import { roleGuide, setupSteps } from '@/lib/iam/guide';
import { Badge, Table } from '../forms';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('guide.title') };
}
export const dynamic = 'force-dynamic';

const creations: [Key, Key, Key][] = [
  ['guide.what.scope_types', 'guide.where.countries_types', 'guide.who.super'],
  ['guide.what.countries', 'guide.where.countries', 'guide.who.super'],
  ['guide.what.country_admin', 'guide.where.invite_country', 'guide.who.super'],
  ['guide.what.institutions', 'guide.where.countries_inside', 'guide.who.country_admin'],
  ['guide.what.institution_admin', 'guide.where.invite_institution', 'guide.who.country_admin'],
  ['guide.what.public_site', 'guide.where.site', 'guide.who.institution_admin'],
  ['guide.what.faculties', 'guide.where.faculties', 'guide.who.institution_admin_dean'],
  ['guide.what.deans', 'guide.where.invite_unit', 'guide.who.institution_dean_head'],
  ['guide.what.streams', 'guide.where.catalogue_ref', 'guide.who.head_dean'],
  ['guide.what.programs', 'guide.where.catalogue_programs', 'guide.who.head_lead'],
  ['guide.what.lessons', 'guide.where.online_courses', 'guide.who.teacher'],
  ['guide.what.admissions', 'guide.where.admissions', 'guide.who.admissions_officer'],
  ['guide.what.enrolments', 'guide.where.registry', 'guide.who.registrar'],
];

const levelLabels: Record<string, Key> = { platform: 'scope.level.platform', territory: 'scope.level.territory', institution: 'scope.level.institution', unit: 'scope.level.unit' };

export default async function Guide() {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const roles = await roleGuide(settings);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <span aria-current="page">{t('guide.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('guide.eyebrow')}</p><h1>{t('guide.heading')}</h1>
        <ol className="guide-chain">
          <li>{t('guide.chain.super')}</li>
          <li>{t('guide.chain.country')}</li>
          <li>{t('guide.chain.institution')}</li>
          <li>{t('guide.chain.unit')}</li>
          <li>{t('guide.chain.teacher')}</li>
        </ol>
        <p>{t('guide.chain.rule')}</p></section>
      <section className="studio-panel" aria-labelledby="creations">
        <h2 id="creations">{t('guide.creations')}</h2>
        <Table label={t('guide.creations')} head={[t('guide.col.what'), t('guide.col.where'), t('guide.col.who')]}>
          {creations.map(([what, where, who]) => <tr key={what}><td>{t(what)}</td><td>{t(where)}</td><td>{t(who)}</td></tr>)}
        </Table>
      </section>
      <section className="studio-panel" aria-labelledby="ordre">
        <h2 id="ordre">{t('guide.setup_order')}</h2>
        <ol>{setupSteps.map(step => <li key={step.key}><a href={step.href}>{t(step.title)}</a> — {t(step.detail)}</li>)}</ol>
      </section>
      <section className="studio-panel" aria-labelledby="roles">
        <h2 id="roles">{t('guide.roles')}</h2>
        <p className="studio-help">{t('guide.roles_help')}</p>
        <Table label={t('common.roles')} head={[t('common.role'), t('common.level'), t('guide.col.mission'), t('common.permissions')]}>
          {roles.map(role => (
            <tr key={role.code}><td><strong>{role.label ?? role.code}</strong></td>
              <td><Badge tone="info">{t(levelLabels[role.level]) ?? role.level}</Badge></td>
              <td>{role.description ?? '—'}</td><td className="muted">{role.code === 'platform_admin' ? t('common.all_f') : role.permissions.filter(Boolean).join(' · ')}</td></tr>
          ))}
        </Table>
      </section>
    </main>
  );
}
