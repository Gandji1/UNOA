import type { ReactNode } from 'react';
import type { programDetails } from '@/lib/catalog/programs';
import { regulatoryLabels } from '@/lib/catalog/public';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { regulatoryBadge, stateBadge } from './labels';
import { speak } from '@/lib/i18n/locale';

type Data = Awaited<ReturnType<typeof programDetails>>;
const path = '/administration/catalogue';
const api = '/api/v1/catalog/';

export async function ProgramView({ data, actor, notice }: { data: Data; actor: string; notice: ReactNode }) {
  const { moment, t } = await speak();
  const { program, scope, labels, versions, authorizations, territories } = data;
  const back = `${path}?program=${program.id}`;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs">
        <a href="/espace">{t('nav.my_space')}</a> › <a href={path}>{t('cat.title')}</a> ›{' '}
        <a href={`${path}?scope=${program.owner_scope_id}`}>{program.owner_label}</a> › <span aria-current="page">{program.code}</span>
      </nav>
      <section className="studio-heading">
        <p className="eyebrow">{program.kind_label}{program.field_label ? ' · ' + program.field_label : ''}</p>
        <h1>{program.title}</h1>
        <p>Code {program.code} · {regulatoryLabels[program.regulatory_status]}
          {program.admission_allowed ? ' · candidatures autorisables' : ' · candidatures non autorisables'}</p>
      </section>
      {notice}

      <Panel title={t('prog.versions')} id="versions">
        <Table label={t('common.versions')} head={[t('common.version'), t('common.name_of'), t('common.state'), t('common.publication'), t('prog.applications')]}>
          {versions.map(version => (
            <tr key={version.id}>
              <td><a href={`${path}?version=${version.id}`}>v{version.number}</a></td>
              <td>{version.title}</td><td>{stateBadge(version.state)}</td>
              <td>{version.published_at ? moment(version.published_at) : '—'}</td>
              <td>{version.admission_open ? <Badge tone="ok">ouvertes</Badge> : <Badge tone="muted">{t('prog.closed_lc')}</Badge>}</td>
            </tr>
          ))}
        </Table>
        <p className="studio-help">{t('prog.versions_help')}</p>
      </Panel>

      <Panel title={t('prog.legal')} id="autorisations">
        <p>Statut en vigueur : {regulatoryBadge(program.regulatory_status)}. Seule une pièce enregistrée puis vérifiée par une
          seconde personne produit un statut. Aucune autorisation n’est présumée.</p>
        {authorizations.length === 0 ? <p>{t('prog.no_document')}</p> : (
          <Table label={t('prog.authorisations')} head={[t('common.status'), t('prog.authority'), t('common.piece'), t('common.zone'), t('common.validity'), t('prog.verification')]}>
            {authorizations.map(item => (
              <tr key={item.id}>
                <td>{regulatoryBadge(item.status)}</td><td>{item.authority}</td><td>{item.evidence}</td>
                <td>{item.territory_label ?? t('prog.all_zones')}</td>
                <td>{moment(item.valid_from)} → {moment(item.valid_until)}</td>
                <td>{item.verified_at ? t('prog.verified_on') + moment(item.verified_at)
                  : scope?.authorize && item.recorded_by !== actor ? (
                    <ActionForm inline action={`${api}authorizations/${item.id}/verify`} back={back}
                      hidden={{ programId: program.id }} submit={t('prog.confirm_after_check')} />
                  ) : <Badge tone="warn">{t('prog.to_verify')}</Badge>}</td>
              </tr>
            ))}
          </Table>
        )}
        {scope?.authorize && (
          <Editor summary={t('prog.record_document')}>
            <ActionForm action={`${api}programs/${program.id}/authorizations`} back={back} submit={t('common.save')}
              confirm={t('prog.document_help')}>
              <label>{t('common.status')}<select name="status">
                {Object.entries(regulatoryLabels).filter(([key]) => key !== 'unverified').map(([value, label]) =>
                  <option key={value} value={value}>{label}</option>)}
              </select></label>
              <label>{t('prog.authority')}<input name="authority" required maxLength={200} /></label>
              <label className="studio-wide">{t('prog.document_reference')}<input name="evidence" required maxLength={1000} /></label>
              <label>{t('common.zone')}<select name="territoryId" defaultValue="">
                <option value="">{t('prog.all_zones')}</option>
                {territories.map(zone => <option key={zone.id} value={zone.id}>{zone.label}</option>)}
              </select></label>
              <label>{t('prog.valid_from')}<input type="datetime-local" name="validFrom" required /></label>
              <label>{t('prog.valid_until')}<input type="datetime-local" name="validUntil" /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('prog.translated_titles')} id="traductions">
        {labels.length === 0 ? <p>{t('prog.no_translation')}</p> : (
          <Table label={t('prog.translations')} head={[t('common.language'), t('common.name_of'), t('common.summary')]}>
            {labels.map(item => <tr key={item.language}><td>{item.language}</td><td>{item.title}</td><td>{item.summary ?? '—'}</td></tr>)}
          </Table>
        )}
        {scope?.write && (
          <Editor summary={t('prog.add_translation')}>
            <ActionForm action={`${api}programs/${program.id}/labels`} back={back} submit={t('common.save')}>
              <label>{t('common.language')}<input name="language" required maxLength={6} placeholder="en" /></label>
              <label>{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label className="studio-wide">{t('common.summary')}<textarea name="summary" maxLength={2000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
    </main>
  );
}
