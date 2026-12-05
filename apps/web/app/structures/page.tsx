import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { publicOrganisation } from '@/lib/org/store';
import { currentSite } from '@/lib/site/store';
import { SiteMissing } from '../site-missing';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('common.structures'), description: 'Organigramme public de l’université' };
}
export const dynamic = 'force-dynamic';

// A titular holder needs no mention; a deputy or an interim one does.
const capacityLabels: Record<string, Key> = { deputy: 'office.deputy_lc', interim: 'office.interim_lc' };
type Organisation = Awaited<ReturnType<typeof publicOrganisation>>;

async function Branch({ parent, data }: { parent: string; data: Organisation }) {
  const { t } = await speak();
  const units = data.units.filter(unit => unit.parent_id === parent);
  if (units.length === 0) return null;
  return (
    <ul className="org-tree">
      {units.map(unit => (
        <li key={unit.id}>
          <strong>{unit.label}</strong> <span className="muted">· {unit.type_label}</span>
          {unit.mission && <p>{unit.mission}</p>}
          {data.positions.filter(position => position.unit_id === unit.id).map((position, index) => (
            <p key={index} className="muted">{position.title} : {position.holder}{capacityLabels[position.capacity] ? ` (${t(capacityLabels[position.capacity])})` : ''}</p>
          ))}
          <Branch parent={unit.id} data={data} />
        </li>
      ))}
    </ul>
  );
}

export default async function Structures() {
  const { t } = await speak();
  const settings = iamSettings();
  const site = await currentSite();
  if (!settings || !site) return <SiteMissing />;
  const data = await publicOrganisation(settings, site.site_id).catch(() => null);
  const institutions: [string, string][] = data ? [...new Map<string, string>(data.units.map(unit => [unit.institution_id, unit.institution_label] as [string, string])).entries()] : [];
  return (
    <main id="contenu" className="page">
      <section className="page-heading"><p className="eyebrow">Université</p><h1>{t('common.structures')}</h1>
        <p>Facultés, écoles, instituts, départements et laboratoires publiés par l’université.</p></section>
      {!data ? <p className="card-note" role="status">L’organigramme est momentanément indisponible.</p>
        : institutions.length === 0 ? <p className="card-note">Aucune composante n’est encore publiée.</p>
        : institutions.map(([id, label]) => (
          <section key={id} className="studio-panel"><h2>{label}</h2><Branch parent={id} data={data} /></section>
        ))}
    </main>
  );
}
