import type { ReactNode } from 'react';
import type { catalogContexts } from '@/lib/catalog/access';
import type { catalogOverview } from '@/lib/catalog/references';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { regulatoryBadge, stateBadge } from './labels';
import { speak } from '@/lib/i18n/locale';

type Data = Awaited<ReturnType<typeof catalogOverview>>;
type Contexts = Awaited<ReturnType<typeof catalogContexts>>;
const path = '/administration/catalogue';
const api = '/api/v1/catalog/';

export async function Overview({ data, contexts, notice, advanced = false }: { data: Data; contexts: Contexts; notice: ReactNode; advanced?: boolean }) {
  const { t } = await speak();
  const { scope, fieldTypes, kinds, fields, programs, courses, competencies } = data;
  const back = `${path}?scope=${scope.id}`;
  const activeFields = fields.filter(item => item.status === 'active');
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs">
        <a href="/espace">{t('nav.my_space')}</a> › <a href={path}>{t('cat.title')}</a> › <span aria-current="page">{scope.label}</span>
      </nav>
      <section className="studio-heading">
        <p className="eyebrow">{t('cat.academic_catalogue', { type: scope.type_label })}</p>
        <h1>{scope.label}</h1>
        <p>{t('cat.lead')}</p>
      </section>
      {notice}

      <section className="studio-panel" aria-label={t('cat.pick_unit')}>
        <form method="get" className="studio-form studio-filters">
          <label>{t('cat.institution_or_unit')}<select name="scope" defaultValue={scope.id}>
            {contexts.map(item => <option key={item.id} value={item.id}>{item.nature === 'institution' ? '◆ ' : ''}{item.label}</option>)}
          </select></label>
          <button className="action" type="submit">{t('common.view')}</button>
        </form>
      </section>

      <Panel title={t('cat.programs')} id="programmes">
        {programs.length === 0 ? <p>{t('cat.no_program')}</p> : (
          <Table label={t('cat.programs')} head={[t('common.code'), t('common.name_of'), t('common.nature'), t('cat.stream'), t('cat.last_version'), t('cat.legal_status')]}>
            {programs.map(item => (
              <tr key={item.id}>
                <td>{item.code}</td>
                <td><a href={`${path}?program=${item.id}`}>{item.title}</a></td>
                <td>{item.kind_label}</td><td>{item.field_label ?? '—'}</td>
                <td>{item.current_number ? <>v{item.current_number} {stateBadge(item.current_state!)}</> : '—'}</td>
                <td>{regulatoryBadge(item.regulatory_status)}</td>
              </tr>
            ))}
          </Table>
        )}
        {scope.creates && (kinds.length === 0 ? (
          <p className="studio-help">{t('cat.declare_kind_first')}</p>
        ) : (
          <Editor summary={t('cat.create_program')}>
            <ActionForm action={`${api}programs`} back={back} hidden={{ scopeId: scope.id }} submit={t('cat.create_draft')}
              confirm={t('cat.create_warning')}>
              <label>{t('common.nature')}<select name="kindCode" required>
                {kinds.map(kind => <option key={kind.code} value={kind.code}>{kind.label}{kind.degree_awarding ? t('cat.awarding_suffix') : ''}</option>)}
              </select></label>
              <label>{t('cat.taxonomy_entry')}<select name="fieldId" defaultValue="">
                <option value="">{t('cat.none_m')}</option>
                {activeFields.map(item => <option key={item.id} value={item.id}>{item.type_label} · {item.label}</option>)}
              </select></label>
              <label>{t('common.code')}<input name="code" required maxLength={32} /></label>
              <label>{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label>{t('cat.period_organisation')}<input name="organisation" required maxLength={120} placeholder="semestrielle, trimestrielle, modulaire…" /></label>
              <label>{t('common.duration')}<input name="duration" required maxLength={120} /></label>
              <label>{t('common.modality')}<input name="deliveryMode" required maxLength={120} placeholder={t('cat.modality_hint')} /></label>
              <label>{t('cat.credit_unit')}<input name="creditUnit" required maxLength={60} /></label>
              <label>{t('cat.total_credits')}<input type="number" name="expectedCredits" min={0} step="0.01" /></label>
              <label>{t('cat.languages')}<input name="languages" maxLength={120} placeholder={t('cat.languages_hint')} /></label>
            </ActionForm>
          </Editor>
        ))}
      </Panel>

      <Panel title={t('cat.taxonomy')} id="domaines">
        {fields.length === 0 ? <p>{t('cat.no_taxonomy')}</p> : (
          <Table label={t('cat.taxonomy_short')} head={[t('common.code'), t('common.label'), t('common.type'), t('cat.attachment'), t('common.structure'), t('common.state')]}>
            {fields.map(item => (
              <tr key={item.id}>
                <td>{item.code}</td><td>{item.label}</td><td>{item.type_label}</td>
                <td>{fields.find(parent => parent.id === item.parent_id)?.label ?? '—'}</td>
                <td>{item.owner_label}</td>
                <td>{item.status === 'active' ? <Badge tone="ok">{t('state.active_m')}</Badge> : <Badge tone="muted">{t('state.archived_m')}</Badge>}
                  {item.status === 'active' && scope.write && (
                    <ActionForm inline action={`${api}fields/${item.id}/archive`} back={back} hidden={{ scopeId: scope.id }} submit={t('act.archive')} />
                  )}</td>
              </tr>
            ))}
          </Table>
        )}
        {scope.creates && fieldTypes.length > 0 && (
          <Editor summary={t('cat.add_taxonomy')}>
            <ActionForm action={`${api}fields`} back={back} hidden={{ scopeId: scope.id }} submit={t('common.add')}>
              <label>{t('common.type')}<select name="typeCode" required>
                {fieldTypes.map(type => <option key={type.code} value={type.code}>{type.label}</option>)}
              </select></label>
              <label>{t('cat.attach_to')}<select name="parentId" defaultValue="">
                <option value="">{t('cat.taxonomy_root')}</option>
                {activeFields.map(item => <option key={item.id} value={item.id}>{item.type_label} · {item.label}</option>)}
              </select></label>
              <label>{t('common.code')}<input name="code" required maxLength={32} /></label>
              <label>{t('common.label')}<input name="label" required maxLength={200} /></label>
              <label className="studio-wide">{t('common.description')}<textarea name="description" maxLength={2000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('cat.courses')} id="cours">
        <p className="studio-help">{t('cat.shared_course')}</p>
        {courses.length === 0 ? <p>{t('cat.no_course')}</p> : (
          <Table label={t('cat.course')} head={[t('common.code'), t('common.name_of'), t('cat.using_programs')]}>
            {courses.map(item => <tr key={item.id}><td>{item.code}</td><td>{item.title}</td><td>{item.programs}</td></tr>)}
          </Table>
        )}
        {scope.creates && (
          <Editor summary={t('cat.create_course')}>
            <ActionForm action={`${api}courses`} back={back} hidden={{ scopeId: scope.id }} submit={t('common.create')}>
              <label>{t('common.code')}<input name="code" required maxLength={32} /></label>
              <label>{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label className="studio-wide">{t('common.description')}<textarea name="description" maxLength={2000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('cat.competences')} id="competences">
        {competencies.length === 0 ? <p>{t('cat.no_competence')}</p> : (
          <Table label={t('cat.competences_short')} head={[t('common.code'), t('common.label'), t('common.description')]}>
            {competencies.map(item => <tr key={item.id}><td>{item.code}</td><td>{item.label}</td><td>{item.description ?? '—'}</td></tr>)}
          </Table>
        )}
        {scope.creates && (
          <Editor summary={t('cat.define_competence')}>
            <ActionForm action={`${api}competencies`} back={back} hidden={{ scopeId: scope.id }} submit={t('cat.define')}>
              <label>{t('common.code')}<input name="code" required maxLength={32} /></label>
              <label>{t('common.label')}<input name="label" required maxLength={200} /></label>
              <label className="studio-wide">{t('common.description')}<textarea name="description" maxLength={2000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      {!advanced && scope.define && <p className="muted"><a href={`?scope=${scope.id}&avance=1`}>{t('cat.reference_types')}</a></p>}
      {advanced && <Panel title={t('cat.references')} id="referentiels">
        <div className="two-columns">
          <div><h3>{t('cat.program_kinds')}</h3>
            {kinds.length === 0 ? <p>{t('cat.no_program_kind')}</p> : <ul>{kinds.map(kind => (
              <li key={kind.code}>{kind.label} {kind.degree_awarding ? <Badge tone="info">{t('cat.awarding')}</Badge> : <Badge tone="muted">{t('cat.not_awarding')}</Badge>}</li>
            ))}</ul>}</div>
          <div><h3>{t('cat.taxonomy_types')}</h3>
            {fieldTypes.length === 0 ? <p>{t('cat.no_taxonomy_type')}</p> : <ul>{fieldTypes.map(type => (
              <li key={type.code}>{type.label}<span className="muted"> · {type.root_allowed ? t('cat.root_allowed') : ''}{type.parents.length ? t('cat.under_parents', { parents: type.parents.join(', ') }) : ''}</span></li>
            ))}</ul>}</div>
        </div>
        {scope.define && (
          <>
            <Editor summary={t('cat.declare_program_kind')}>
              <ActionForm action={`${api}program-kinds`} back={back} submit={t('act.declare')}>
                <label>{t('cat.technical_code')}<input name="code" required maxLength={63} pattern="[a-z][a-z0-9_]*" /></label>
                <label>{t('common.label')}<input name="label" required maxLength={120} /></label>
                <label className="studio-checkbox"><input type="checkbox" name="degreeAwarding" /> {t('cat.leads_to_degree')}</label>
                <label className="studio-wide">{t('common.description')}<textarea name="description" maxLength={1000} /></label>
              </ActionForm>
            </Editor>
            <Editor summary={t('cat.declare_taxonomy_type')}>
              <ActionForm action={`${api}field-types`} back={back} submit={t('act.declare')}>
                <label>{t('cat.technical_code')}<input name="code" required maxLength={63} pattern="[a-z][a-z0-9_]*" /></label>
                <label>{t('common.label')}<input name="label" required maxLength={120} /></label>
                <label className="studio-checkbox"><input type="checkbox" name="rootAllowed" /> {t('cat.may_be_root')}</label>
                <fieldset className="studio-wide"><legend>{t('cat.may_stand_under')}</legend>
                  {fieldTypes.length === 0 ? <p>{t('cat.no_existing_type')}</p> : fieldTypes.map(type => (
                    <label key={type.code} className="studio-checkbox"><input type="checkbox" name="parentTypes" value={type.code} /> {type.label}</label>
                  ))}
                </fieldset>
              </ActionForm>
            </Editor>
          </>
        )}
      </Panel>}
    </main>
  );
}
