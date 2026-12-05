import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { categoryLabels, credContexts, credOverview, eligibilityLabels, placeholders, stateLabels } from '@/lib/credentials/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('doc.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/documents';
const api = '/api/v1/cred/';
const typeStates: Record<string, [Key, 'warn' | 'ok' | 'muted']> = { draft: ['state.to_approve', 'warn'], published: ['state.approved_m', 'ok'], retired: ['state.withdrawn_m', 'muted'], superseded: ['state.superseded_m', 'muted'] };

export default async function DocumentsAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await credOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('doc.title')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('doc.title')}</span>}</nav>;
  if (!data) {
    const scopes = await credContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('doc.title')}</h1><p>{t('common.pick_institution')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_institution')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  const published = data.types.filter(type => type.state === 'published');
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('common.documents')}</p><h1>Documents et diplômes — {data.scope.label}</h1>
        <p>{t('doc.lead')}</p></section>
      {notice}
      <Panel title={t('doc.types')} id="types">
        {data.types.length === 0 ? <p>{t('doc.no_type')}</p> : (
          <Table label={t('doc.types')} head={[t('common.type'), t('common.category'), t('doc.authority'), t('common.condition'), t('doc.signatures'), t('common.state'), '']}>
            {data.types.map(type => {
              const program = data.programs.find(item => item.id === type.program_id);
              return (
                <tr key={type.id}><td>{type.label}<br /><span className="muted">{type.code}{type.program ? ` · ${type.program}` : ''}</span></td><td>{categoryLabels[type.category]}
                  {type.category === 'institutional_diploma' && (program?.authorised ? <> <Badge tone="ok">habilitation en vigueur</Badge></> : <> <Badge tone="danger">{t('doc.locked_no_right')}</Badge></>)}</td>
                  <td>{type.issuing_authority}</td><td>{eligibilityLabels[type.eligibility]}</td><td>{type.required_signatures}</td><td><Badge tone={typeStates[type.state][1]}>{t(typeStates[type.state][0])}</Badge></td>
                  <td>{can.approve && type.state === 'draft' && type.author_id !== actor && <ActionForm inline action={api + 'publish-type'} back={back} hidden={{ typeId: type.id }} submit={t('act.approve')} />}
                    {can.approve && type.state === 'published' && <ActionForm inline action={api + 'retire-type'} back={back} hidden={{ typeId: type.id }} submit={t('common.remove')} />}</td></tr>
              );
            })}
          </Table>
        )}
        {can.design && (
          <Editor summary={t('doc.new_type')}>
            <ActionForm action={api + 'types'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('doc.save_type')}>
              <label>{t('common.code')}<input name="code" required maxLength={16} pattern="[A-Za-z0-9][A-Za-z0-9-]{1,15}" /></label>
              <label>{t('common.label')}<input name="label" required maxLength={160} /></label>
              <label>{t('common.category')}<select name="category">{Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label>{t('doc.authority')}<input name="issuingAuthority" required maxLength={200} /></label>
              <label>{t('doc.program_required')}<select name="programId"><option value="">—</option>{data.programs.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
              <label>{t('common.condition')}<select name="eligibility">{Object.entries(eligibilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label>{t('doc.signatures_required')}<input name="requiredSignatures" inputMode="numeric" defaultValue="1" /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('doc.templates_by_language')} id="modeles">
        <p className="studio-help">Champs disponibles : {placeholders.map(item => `{{${item}}}`).join(', ')}. Chaque publication crée une nouvelle version ; les versions émises restent archivées.</p>
        {data.templates.length === 0 ? <p>{t('empty.no_template')}</p> : (
          <Table label={t('doc.templates')} head={[t('common.type'), t('common.language'), t('common.version'), t('common.title'), t('common.state'), '']}>
            {data.templates.map(template => <tr key={template.id}><td>{data.types.find(type => type.id === template.type_id)?.label}</td><td>{template.language}</td><td>v{template.version}</td>
              <td>{template.title}</td><td><Badge tone={typeStates[template.state][1]}>{t(typeStates[template.state][0])}</Badge></td>
              <td>{can.approve && template.state === 'draft' && template.author_id !== actor && <ActionForm inline action={api + 'publish-template'} back={back} hidden={{ templateId: template.id }} submit={t('act.approve')} />}</td></tr>)}
          </Table>
        )}
        {can.design && data.types.length > 0 && (
          <Editor summary={t('doc.new_template')}>
            <ActionForm action={api + 'templates'} back={back} submit={t('doc.save_template')}>
              <label>{t('common.type')}<select name="typeId">{data.types.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}</select></label>
              <label>{t('common.language')}<input name="language" required defaultValue="fr" maxLength={6} /></label>
              <label className="studio-wide">{t('common.title')}<input name="title" required maxLength={200} /></label>
              <label className="studio-wide">{t('doc.body')}<textarea name="body" required rows={6} maxLength={8000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      {can.issue && published.length > 0 && (
        <Panel title={t('doc.prepare')} id="preparer">
          <ActionForm action={api + 'prepare'} back={back} submit={t('doc.prepare_submit')}>
            <label>{t('common.type')}<select name="typeId">{published.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}</select></label>
            <label>{t('role.student')}<select name="studentId">{data.students.map(item => <option key={item.id} value={item.id}>{item.name} · {item.matricule}</option>)}</select></label>
            <label>{t('common.language')}<input name="language" defaultValue="fr" maxLength={6} /></label>
          </ActionForm>
        </Panel>
      )}

      <Panel title={t('doc.register')} id="registre">
        {data.credentials.length === 0 ? <p>{t('empty.no_document')}</p> : (
          <Table label={t('doc.register_title')} head={[t('common.number'), t('common.type'), t('office.titular'), t('doc.signatures'), t('common.state'), '']}>
            {data.credentials.map(item => <tr key={item.id}><td>{item.number}{item.replaces && <><br /><span className="muted">{t('doc.reissue')}</span></>}</td><td>{item.type}</td><td>{item.name}<br /><span className="muted">{item.matricule}</span></td>
              <td>{item.signatures.length} / {item.required}{item.signatures.length > 0 && <><br /><span className="muted">{item.signatures.map(sig => sig.signer).join(', ')}</span></>}</td>
              <td><Badge tone={item.state === 'issued' ? 'ok' : item.state === 'revoked' ? 'danger' : 'warn'}>{stateLabels[item.state]}</Badge>{item.issued_at && <><br /><span className="muted">{moment(item.issued_at)}</span></>}{item.reason && <><br /><span className="muted">{item.reason}</span></>}</td>
              <td><a href={`/documents/voir?id=${item.id}`}>{t('doc.see')}</a>
                {can.sign && item.state === 'pending_signature' && item.requested_by !== actor && !item.signatures.some(sig => sig.signer_id === actor) && <ActionForm inline action={api + 'sign'} back={back} hidden={{ credentialId: item.id }} submit={t('act.sign')} />}
                {can.revoke && item.state !== 'revoked' && (
                  <Editor summary={t('act.revoke')}>
                    <ActionForm action={api + 'revoke'} back={back} hidden={{ credentialId: item.id }} submit={t('act.revoke')}>
                      <label className="studio-wide">{t('common.reason')}<input name="reason" required maxLength={1000} /></label>
                    </ActionForm>
                    {item.state === 'issued' && <ActionForm action={api + 'reissue'} back={back} hidden={{ credentialId: item.id }} submit={t('doc.revoke_reissue')}>
                      <label className="studio-wide">{t('common.reason')}<input name="reason" required maxLength={1000} /></label>
                    </ActionForm>}
                  </Editor>
                )}</td></tr>)}
          </Table>
        )}
      </Panel>
    </main>
  );
}
