import type { Metadata } from 'next';
import { iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { publicSheet, type PublicSheet } from '@/lib/catalog/public';
import { currentSite } from '@/lib/site/store';
import { regulatoryLabels } from '@/lib/catalog/public';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('cmp.title') };
}
export const dynamic = 'force-dynamic';

export default async function Comparer({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { t } = await speak();
  const { id } = await searchParams;
  const ids = (Array.isArray(id) ? id : id ? [id] : []).filter(value => scopeIdFormat.test(value)).slice(0, 4);
  const settings = iamSettings();
  const site = await currentSite();
  const sheets = settings && site
    ? (await Promise.all(ids.map(value => publicSheet(settings, site.site_id, value).catch(() => null)))).filter((item): item is PublicSheet => !!item)
    : [];
  const rows: [string, (sheet: PublicSheet) => string][] = [
    [t('common.nature'), sheet => sheet.program.kind],
    [t('common.structure'), sheet => sheet.program.owner + ' · ' + sheet.program.institution],
    [t('cmp.legal_status'), sheet => t(regulatoryLabels[sheet.program.regulatoryStatus])],
    [t('cmp.applications'), sheet => sheet.program.admissionOpen ? t('cmp.open_f') : t('cmp.closed_f')],
    [t('common.duration'), sheet => sheet.version.duration],
    [t('common.organisation'), sheet => sheet.version.organisation],
    [t('common.modality'), sheet => sheet.version.deliveryMode],
    [t('cmp.credits'), sheet => sheet.version.expectedCredits ? `${Number(sheet.version.expectedCredits)} ${sheet.version.creditUnit}` : '—'],
    [t('common.languages'), sheet => sheet.version.languages.join(', ') || '—'],
    [t('common.zones'), sheet => sheet.territories.join(', ') || '—'],
    [t('common.periods'), sheet => String(sheet.periods.length)],
    [t('cmp.placements_dissertations'), sheet => sheet.requirements.map(item => item.label).join(', ') || '—'],
  ];
  return (
    <main id="contenu" className="page">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/formations">{t('nav.programs')}</a> › Comparer</nav>
      <section className="page-heading"><h1>{t('cmp.title')}</h1></section>
      {sheets.length < 2 ? <p className="card-note">{t('cmp.pick_two')}</p> : (
        <div className="studio-table" role="region" aria-label={t('cmp.eyebrow')} tabIndex={0}>
          <table>
            <thead><tr><th scope="col">{t('common.criterion')}</th>{sheets.map(sheet => <th key={sheet.program.id} scope="col">
              <a href={`/formations/${sheet.program.id}`}>{sheet.version.title}</a></th>)}</tr></thead>
            <tbody>{rows.map(([label, read]) => (
              <tr key={label}><th scope="row">{label}</th>{sheets.map(sheet => <td key={sheet.program.id}>{read(sheet)}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </main>
  );
}
