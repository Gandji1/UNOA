import type { Metadata } from 'next';
import { categoryLabels, myDocuments, stateLabels } from '@/lib/credentials/store';
import { evidenceStates, kindLabels } from '@/lib/external/store';
import { Badge, Panel, Table } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('doc.title') };
}
export const dynamic = 'force-dynamic';

export default async function Documents({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await myDocuments(settings, actor);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('doc.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('doc.heading')}</p><h1>{t('doc.title')}</h1>
        <p>{t('doc.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <Panel title={t('doc.issued_by_institution')} id="delivres">
        {data.credentials.length === 0 ? <p>{t('empty.no_document')}</p> : (
          <Table label={t('doc.title')} head={[t('common.document'), t('common.number'), t('scope.level.institution'), t('doc.issued_on'), t('common.state'), '']}>
            {data.credentials.map(item => <tr key={item.id}><td>{item.type}<br /><span className="muted">{t(categoryLabels[item.category])}</span></td><td>{item.number}</td><td>{item.institution}</td>
              <td>{moment(item.issued_at)}</td><td><Badge tone={item.state === 'issued' ? 'ok' : 'danger'}>{t(stateLabels[item.state])}</Badge></td>
              <td>{item.state === 'issued' && <><a href={`/documents/voir?id=${item.id}`}>{t('doc.show_print')}</a>{item.category === 'badge' && <> · <a href={`/api/v1/cred/badges/${item.id}`}>{t('doc.export_badge')}</a></>}</>}</td></tr>)}
          </Table>
        )}
      </Panel>
      <Panel title={t('doc.external')} id="externes">
        <p className="studio-help">{t('doc.external_help')}</p>
        {data.external.length === 0 ? <p>{t('doc.no_external')}</p> : <ul>{data.external.map(item => <li key={item.id}>{t('doc.external_line', { kind: t(kindLabels[item.kind]), exam: item.exam, authority: item.issuing_authority })}{' '}
          <Badge tone={item.state === 'verified' ? 'ok' : item.state === 'rejected' ? 'danger' : 'warn'}>{t(evidenceStates[item.state])}</Badge></li>)}</ul>}
      </Panel>
    </main>
  );
}
