import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { publicPrograms, type PublicProgram } from '@/lib/catalog/public';
import { currentSite } from '@/lib/site/store';
import { SiteMissing } from '../site-missing';
import { ProgramCard } from '../program-card';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('nav.programs'), description: 'Catalogue des formations publiées' };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value.slice(0, 120) : '';
const distinct = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'fr'));

export default async function Formations({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const settings = iamSettings();
  const site = await currentSite();
  if (!settings || !site) return <SiteMissing />;
  const search = await searchParams;
  let programs: PublicProgram[] | null = null;
  programs = await publicPrograms(settings, site.site_id).catch(() => null);
  const filters = { q: field(search.q), nature: field(search.nature), langue: field(search.langue), zone: field(search.zone), modalite: field(search.modalite) };
  const needle = filters.q.toLocaleLowerCase('fr');
  const shown = (programs ?? []).filter(item =>
    (!needle || [item.title, item.code, item.field_label ?? '', item.owner_label].some(value => value.toLocaleLowerCase('fr').includes(needle))) &&
    (!filters.nature || item.kind_label === filters.nature) &&
    (!filters.langue || item.languages.includes(filters.langue)) &&
    (!filters.zone || item.territories.includes(filters.zone)) &&
    (!filters.modalite || item.delivery_mode === filters.modalite));
  const all = programs ?? [];
  return (
    <main id="contenu" className="page">
      <section className="page-heading">
        <p className="eyebrow">Catalogue</p>
        <h1>{t('nav.programs')}</h1>
        <p>Seules les versions publiées par l’université apparaissent, avec leur statut réglementaire vérifié.</p>
      </section>
      {programs === null ? (
        <p className="card-note" role="status">Le catalogue est momentanément indisponible. Réessayez dans quelques instants.</p>
      ) : all.length === 0 ? (
        <p className="card-note">Aucune formation n’est encore publiée. Le catalogue s’ouvrira dès la publication des premières formations par l’université.</p>
      ) : (
        <>
          <form method="get" className="filters" role="search" aria-label="Filtrer les formations">
            <label>{t('common.research')}<input type="search" name="q" defaultValue={filters.q} maxLength={120} /></label>
            <label>Niveau ou nature<select name="nature" defaultValue={filters.nature}><option value="">{t('common.all_m')}</option>
              {distinct(all.map(item => item.kind_label)).map(value => <option key={value}>{value}</option>)}</select></label>
            <label>{t('common.language')}<select name="langue" defaultValue={filters.langue}><option value="">{t('common.all_f')}</option>
              {distinct(all.flatMap(item => item.languages)).map(value => <option key={value}>{value}</option>)}</select></label>
            <label>{t('common.zone')}<select name="zone" defaultValue={filters.zone}><option value="">{t('common.all_f')}</option>
              {distinct(all.flatMap(item => item.territories)).map(value => <option key={value}>{value}</option>)}</select></label>
            <label>{t('common.modality')}<select name="modalite" defaultValue={filters.modalite}><option value="">{t('common.all_f')}</option>
              {distinct(all.map(item => item.delivery_mode)).map(value => <option key={value}>{value}</option>)}</select></label>
            <button className="action" type="submit">{t('common.filter')}</button>
          </form>
          <p role="status" className="muted">{shown.length} formation(s)</p>
          <form method="get" action="/formations/comparer">
            <ul className="program-grid">{shown.map(item => <ProgramCard key={item.program_id} item={item} compare />)}</ul>
            {shown.length > 1 && <button className="secondary" type="submit">Comparer la sélection</button>}
          </form>
        </>
      )}
    </main>
  );
}
