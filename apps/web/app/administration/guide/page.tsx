import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { iamSettings } from '@/lib/iam/settings';
import { roleGuide, setupSteps } from '@/lib/iam/guide';
import { Badge, Table } from '../forms';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export const metadata: Metadata = { title: 'Qui fait quoi' };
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
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <span aria-current="page">Qui fait quoi</span></nav>
      <section className="studio-heading"><p className="eyebrow">Guide</p><h1>Qui fait quoi, et où</h1>
        <p><strong>Super-administrateur</strong> → crée les pays et nomme les <strong>administrateurs pays</strong> → qui créent les établissements et leurs campus
          et nomment les <strong>administrateurs d’établissement</strong> → qui créent facultés et départements et nomment <strong>doyens</strong> et
          <strong>chefs de département</strong> → qui créent filières, formations et matières et nomment les <strong>enseignants</strong> → qui créent les cours
          et animent les séances en direct. Chacun n’agit que dans son périmètre ; une décision sensible revient à une autre personne que son auteur.</p></section>
      <section className="studio-panel" aria-labelledby="creations">
        <h2 id="creations">Qui crée quoi</h2>
        <Table label="Qui crée quoi" head={['Élément', 'Écran', 'Responsable']}>
          {creations.map(([what, where, who]) => <tr key={what}><td>{t(what)}</td><td>{t(where)}</td><td>{t(who)}</td></tr>)}
        </Table>
      </section>
      <section className="studio-panel" aria-labelledby="ordre">
        <h2 id="ordre">Ordre de mise en route</h2>
        <ol>{setupSteps.map(step => <li key={step.key}><a href={step.href}>{step.title}</a> — {step.detail}</li>)}</ol>
      </section>
      <section className="studio-panel" aria-labelledby="roles">
        <h2 id="roles">Rôles disponibles</h2>
        <p className="studio-help">Rôles types fournis avec la plateforme ; le super-administrateur peut les modifier ou en composer d’autres (Utilisateurs et rôles → Rôles et permissions).
          Un rôle s’attribue au niveau indiqué : plateforme, pays, établissement (ou campus, faculté, département), faculté ou département.</p>
        <Table label={t('common.roles')} head={[t('common.role'), t('common.level'), 'Mission', t('common.permissions')]}>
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
