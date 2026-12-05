import type { ReactNode } from 'react';
import { issueMessages, simulatePlan, type Issue } from '@unoa/domain/curriculum';
import type { versionDetails } from '@/lib/catalog/curriculum';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { regulatoryBadge, requirementLabels, stateBadge } from './labels';
import { speak } from '@/lib/i18n/locale';

type Data = Awaited<ReturnType<typeof versionDetails>>;
const path = '/administration/catalogue';
const api = '/api/v1/catalog/program-versions/';

export function IssueList({ issues }: { issues: Issue[] }) {
  return (
    <ul className="issues">
      {issues.map((issue, index) => (
        <li key={index}>{issueMessages[issue.code]}{issue.subject ? ' : ' + issue.subject : ''}{issue.detail ? ' (' + issue.detail + ')' : ''}</li>
      ))}
    </ul>
  );
}

export async function VersionView({ data, actor, notice, choices, simulate }: {
  data: Data; actor: string; notice: ReactNode; choices: string[]; simulate: boolean;
}) {
  const { t } = await speak();
  const { version, program, scope, issues, periods, groups, units, requirements, competencies, territories,
    equivalences, courses, availableCompetencies, equivalenceSources, zones, model } = data;
  const back = `${path}?version=${version.id}`;
  const action = (part: string) => `${api}${version.id}/${part}`;
  const editable = version.state === 'draft' && scope?.write;
  const unitCode = new Map(units.map(unit => [unit.id, unit.code]));
  const plan = simulate ? simulatePlan(model, choices) : null;
  const electives = units.filter(unit => unit.option_group_id);
  const remove = (kind: string, itemId: string, extra: Record<string, string> = {}) => editable ? (
    <ActionForm inline action={action('remove')} back={back} hidden={{ kind, itemId, ...extra }} submit={t('common.remove')} />
  ) : null;

  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs">
        <a href="/espace">{t('nav.my_space')}</a> › <a href={path}>{t('cat.title')}</a> ›{' '}
        <a href={`${path}?scope=${program.owner_scope_id}`}>{program.owner_label}</a> ›{' '}
        <a href={`${path}?program=${program.id}`}>{program.code}</a> › <span aria-current="page">v{version.number}</span>
      </nav>
      <section className="studio-heading">
        <p className="eyebrow">{t('ver.kind_version', { kind: program.kind_label, number: version.number })}</p>
        <h1>{version.title}</h1>
        <p>{stateBadge(version.state)} {regulatoryBadge(program.regulatory_status)}
          {version.admission_open && <Badge tone="ok">candidatures ouvertes</Badge>}</p>
      </section>
      {notice}

      <Panel title={t('ver.validation')} id="cycle">
        <ol className="steps">
          {['draft', 'review', 'approved', 'published'].map(step => (
            <li key={step} className={version.state === step ? 'current' : undefined}>{stateBadge(step)}</li>
          ))}
        </ol>
        {version.review_note && <p className="studio-notice">{t('ver.review_note', { note: version.review_note })}</p>}
        {issues.length > 0 ? (
          <div><p><strong>{t('ver.inconsistencies')}</strong></p><IssueList issues={issues} /></div>
        ) : <p><Badge tone="ok">{t('ver.consistent')}</Badge></p>}
        <div className="studio-actions">
          {editable && issues.length === 0 && <ActionForm inline action={action('submit')} back={back} submit={t('ver.submit')} />}
          {version.state === 'review' && scope?.review && version.author_id !== actor && (
            <>
              <ActionForm inline action={action('review')} back={back} hidden={{ decision: 'approve' }} submit={t('act.approve')} />
              <ActionForm inline action={action('review')} back={back} hidden={{ decision: 'reject' }} submit={t('ver.back_to_draft')}>
                <label className="sr" htmlFor="note-reject">{t('common.reason')}</label>
                <input id="note-reject" name="note" required maxLength={1000} placeholder={t('ver.back_reason')} />
              </ActionForm>
            </>
          )}
          {version.state === 'review' && version.author_id === actor && <p className="studio-help">{t('ver.review_other')}</p>}
          {version.state === 'approved' && scope?.publish && (
            <ActionForm inline action={action('publish')} back={back} submit={t('ver.publish')} />
          )}
          {version.state === 'published' && scope?.publish && (
            <ActionForm inline action={action('admission')} back={back} hidden={{ open: version.admission_open ? 'false' : 'true' }}
              submit={version.admission_open ? t('ver.close_applications') : t('ver.open_applications')} />
          )}
          {(version.state === 'published' || version.state === 'retired') && scope?.write && (
            <ActionForm inline action={action('derive')} back={`${path}?program=${program.id}`} submit={t('ver.new_version')} />
          )}
        </div>
        {version.state === 'published' && !program.admission_allowed &&
          <p className="studio-help">{t('ver.open_requires_authorisation')}</p>}
      </Panel>

      <Panel title={t('ver.features')} id="caracteristiques">
        <dl className="studio-resolution">
          <div><dt>{t('common.organisation')}</dt><dd>{version.organisation}</dd></div>
          <div><dt>{t('common.duration')}</dt><dd>{version.duration}</dd></div>
          <div><dt>{t('common.modality')}</dt><dd>{version.delivery_mode}</dd></div>
          <div><dt>{t('ver.credits_expected')}</dt><dd>{version.expected_credits ? `${Number(version.expected_credits)} ${version.credit_unit}` : t('ver.unset_m')}</dd></div>
          <div><dt>{t('common.languages')}</dt><dd>{version.languages.join(', ') || '—'}</dd></div>
          <div><dt>{t('ver.capacity')}</dt><dd>{version.capacity ?? t('ver.unset_f')}</dd></div>
        </dl>
        {version.objectives && <p className="lead">{version.objectives}</p>}
        {version.admission && <p><strong>{t('ver.admission')}</strong> {version.admission}</p>}
        {editable && (
          <Editor summary={t('ver.edit_features')}>
            <ActionForm action={action('update')} back={back} submit={t('common.save')}>
              <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} defaultValue={version.title} /></label>
              <label>{t('common.organisation')}<input name="organisation" required maxLength={120} defaultValue={version.organisation} /></label>
              <label>{t('common.duration')}<input name="duration" required maxLength={120} defaultValue={version.duration} /></label>
              <label>{t('common.modality')}<input name="deliveryMode" required maxLength={120} defaultValue={version.delivery_mode} /></label>
              <label>{t('cat.credit_unit')}<input name="creditUnit" required maxLength={60} defaultValue={version.credit_unit} /></label>
              <label>{t('ver.total_expected')}<input type="number" name="expectedCredits" min={0} step="0.01" defaultValue={version.expected_credits ?? ''} /></label>
              <label>{t('common.languages')}<input name="languages" maxLength={120} defaultValue={version.languages.join(' ')} /></label>
              <label>{t('ver.capacity')}<input type="number" name="capacity" min={1} defaultValue={version.capacity ?? ''} /></label>
              <label className="studio-wide">{t('studio.objectives')}<textarea name="objectives" maxLength={4000} defaultValue={version.objectives ?? ''} /></label>
              <label className="studio-wide">{t('ver.admission_conditions')}<textarea name="admission" maxLength={4000} defaultValue={version.admission ?? ''} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('ver.curriculum')} id="maquette">
        {periods.length === 0 && <p>{t('ver.no_period')}</p>}
        {periods.map(period => {
          const periodUnits = units.filter(unit => unit.period_id === period.id);
          const periodGroups = groups.filter(group => group.period_id === period.id);
          const credits = periodUnits.filter(unit => !unit.option_group_id).reduce((sum, unit) => sum + Number(unit.credits), 0);
          return (
            <section key={period.id} className="period" aria-labelledby={'period-' + period.id}>
              <div className="panel-head">
                <h3 id={'period-' + period.id}>{period.ordinal}. {period.label}</h3>
                <span className="muted">{credits} {version.credit_unit} obligatoires</span>
                {periodUnits.length === 0 && periodGroups.length === 0 && remove('period', period.id)}
              </div>
              {periodGroups.map(group => (
                <p key={group.id} className="muted">Options « {group.label} » : choisir {group.min_choices} à {group.max_choices}
                  {' '}{units.every(unit => unit.option_group_id !== group.id) && remove('group', group.id)}</p>
              ))}
              {periodUnits.length === 0 ? <p className="muted">{t('ver.no_unit')}</p> : (
                <Table label={'UE ' + period.label} head={[t('common.code'), 'UE', t('ver.credits'), t('ver.coefficient_short'), t('common.status'), t('ver.volumes'), t('cat.course'), t('studio.prerequisites'), t('cat.competences_short'), '']}>
                  {periodUnits.map(unit => (
                    <tr key={unit.id}>
                      <td>{unit.code}</td><td>{unit.title}</td><td>{Number(unit.credits)}</td><td>{Number(unit.coefficient)}</td>
                      <td>{unit.option_group_id ? <Badge tone="info">option</Badge> : <Badge tone="muted">obligatoire</Badge>}</td>
                      <td>{unit.volumes.map(volume => `${volume.activity} ${Number(volume.hours)} h`).join(', ') || '—'}</td>
                      <td>{unit.courses.map(course => course.code).join(', ') || '—'}</td>
                      <td>{unit.requires.map(required => (
                        <span key={required} className="chip">{unitCode.get(required)}
                          {remove('prerequisite', unit.id, { requiredUnitId: required })}</span>
                      ))}{unit.requires.length === 0 && '—'}</td>
                      <td>{unit.competencies.map(item => `${item.code} (${item.level})`).join(', ') || '—'}</td>
                      <td>{remove('unit', unit.id)}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>
          );
        })}
        {editable && (
          <div className="editor-grid">
            <Editor summary={t('ver.add_period')}>
              <ActionForm action={action('periods')} back={back} submit={t('common.add')}>
                <label>{t('common.rank')}<input type="number" name="ordinal" required min={1} max={100} defaultValue={periods.length + 1} /></label>
                <label>{t('common.label')}<input name="label" required maxLength={120} /></label>
              </ActionForm>
            </Editor>
            {periods.length > 0 && (
              <Editor summary={t('ver.add_option_group')}>
                <ActionForm action={action('groups')} back={back} submit={t('common.add')}>
                  <label>{t('common.period')}<select name="periodId">{periods.map(period => <option key={period.id} value={period.id}>{period.label}</option>)}</select></label>
                  <label>{t('common.label')}<input name="label" required maxLength={160} /></label>
                  <label>{t('ver.minimum')}<input type="number" name="minChoices" required min={0} defaultValue={1} /></label>
                  <label>{t('ver.maximum')}<input type="number" name="maxChoices" required min={1} defaultValue={1} /></label>
                </ActionForm>
              </Editor>
            )}
            {periods.length > 0 && (
              <Editor summary={t('ver.add_unit')}>
                <ActionForm action={action('units')} back={back} submit={t('common.add')}>
                  <label>{t('common.period')}<select name="periodId">{periods.map(period => <option key={period.id} value={period.id}>{period.label}</option>)}</select></label>
                  <label>{t('common.code')}<input name="code" required maxLength={32} /></label>
                  <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} /></label>
                  <label>{t('ver.credits')}<input type="number" name="credits" required min={0} step="0.01" /></label>
                  <label>{t('ver.coefficient')}<input type="number" name="coefficient" min={0.01} step="0.01" defaultValue={1} /></label>
                  <label className="studio-wide">{t('ver.option_group')}<select name="optionGroupId" defaultValue="">
                    <option value="">{t('common.mandatory')}</option>
                    {groups.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}
                  </select></label>
                </ActionForm>
              </Editor>
            )}
            {units.length > 0 && (
              <Editor summary={t('ver.unit_hours')}>
                <ActionForm action={action('volumes')} back={back} submit={t('common.save')}>
                  <label>UE<select name="unitId">{units.map(unit => <option key={unit.id} value={unit.id}>{unit.code}</option>)}</select></label>
                  <label>{t('common.activity')}<input name="activity" required maxLength={60} placeholder={t('ver.activity_hint')} /></label>
                  <label>{t('staff.hours')}<input type="number" name="hours" required min={0.01} step="0.01" /></label>
                </ActionForm>
              </Editor>
            )}
            {units.length > 0 && courses.length > 0 && (
              <Editor summary={t('ver.attach_course')}>
                <ActionForm action={action('courses')} back={back} submit={t('ver.attach')}>
                  <label>UE<select name="unitId">{units.map(unit => <option key={unit.id} value={unit.id}>{unit.code}</option>)}</select></label>
                  <label>{t('cat.course')}<select name="courseId">{courses.map(course => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}</select></label>
                  <label>{t('ver.coefficient')}<input type="number" name="coefficient" min={0.01} step="0.01" defaultValue={1} /></label>
                  <label>{t('ver.credits_optional')}<input type="number" name="credits" min={0} step="0.01" /></label>
                </ActionForm>
              </Editor>
            )}
            {units.length > 1 && (
              <Editor summary={t('ver.add_prerequisite')}>
                <ActionForm action={action('prerequisites')} back={back} submit={t('common.add')}
                  confirm={t('ver.prerequisite_help')}>
                  <label>UE<select name="unitId">{units.map(unit => <option key={unit.id} value={unit.id}>{unit.code}</option>)}</select></label>
                  <label>{t('ver.requires')}<select name="requiredUnitId">{units.map(unit => <option key={unit.id} value={unit.id}>{unit.code}</option>)}</select></label>
                </ActionForm>
              </Editor>
            )}
          </div>
        )}
      </Panel>

      <Panel title={t('ver.target_competences')} id="competences-version">
        {competencies.length === 0 ? <p>{t('ver.no_attached_competence')}</p> : <ul>{competencies.map(item => <li key={item.id}>{item.code} · {item.label}</li>)}</ul>}
        {editable && availableCompetencies.length > 0 && (
          <Editor summary={t('ver.attach_competence')}>
            <ActionForm action={action('competencies')} back={back} submit={t('ver.attach')}>
              <label>{t('ver.competence')}<select name="competencyId">{availableCompetencies.map(item => <option key={item.id} value={item.id}>{item.code} · {item.label}</option>)}</select></label>
              <label>{t('ver.unit_optional')}<select name="unitId" defaultValue=""><option value="">{t('ver.program_only')}</option>
                {units.map(unit => <option key={unit.id} value={unit.id}>{unit.code}</option>)}</select></label>
              <label>{t('ver.target_level')}<input name="level" maxLength={60} placeholder={t('ver.level_hint')} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('ver.requirements')} id="exigences">
        {requirements.length === 0 ? <p>{t('ver.no_requirement')}</p> : (
          <Table label={t('ver.requirements_short')} head={[t('common.nature'), t('common.label'), t('ver.credits'), t('common.mandatory'), t('common.conditions'), '']}>
            {requirements.map(item => (
              <tr key={item.id}><td>{t(requirementLabels[item.kind])}</td><td>{item.label}</td><td>{item.credits ? Number(item.credits) : '—'}</td>
                <td>{item.mandatory ? t('common.yes') : t('common.no')}</td><td>{item.conditions ?? '—'}</td><td>{remove('requirement', item.id)}</td></tr>
            ))}
          </Table>
        )}
        {editable && (
          <Editor summary={t('ver.add_requirement')}>
            <ActionForm action={action('requirements')} back={back} submit={t('common.add')}>
              <label>{t('common.nature')}<select name="kind">{Object.entries(requirementLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
              <label>{t('common.label')}<input name="label" required maxLength={200} /></label>
              <label>{t('common.period')}<select name="periodId" defaultValue=""><option value="">{t('ver.whole_program')}</option>
                {periods.map(period => <option key={period.id} value={period.id}>{period.label}</option>)}</select></label>
              <label>{t('ver.credits')}<input type="number" name="credits" min={0} step="0.01" /></label>
              <input type="hidden" name="mandatory" value="false" />
              <label className="studio-checkbox"><input type="checkbox" name="mandatory" defaultChecked /> {t('common.mandatory')}</label>
              <label className="studio-wide">{t('common.conditions')}<textarea name="conditions" maxLength={2000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('ver.zones')} id="zones">
        {territories.length === 0 ? <p>{t('ver.no_zone')}</p> : (
          <ul>{territories.map(item => <li key={item.id}>{item.label} {remove('territory', item.id)}</li>)}</ul>
        )}
        {editable && zones.length > 0 && (
          <ActionForm action={action('territories')} back={back} submit={t('ver.add_zone')}>
            <label>{t('ver.territory')}<select name="territoryId">{zones.map(zone => <option key={zone.id} value={zone.id}>{zone.label}</option>)}</select></label>
          </ActionForm>
        )}
      </Panel>

      <Panel title={t('ver.equivalences')} id="equivalences">
        {equivalences.length === 0 ? <p>{t('ver.no_equivalence')}</p> : (
          <Table label={t('ver.equivalences')} head={[t('ver.unit_of_version'), t('ver.equivalent_to'), t('ver.note'), '']}>
            {equivalences.map(item => (
              <tr key={item.id}><td>{item.target_code}</td><td>{item.source_program} v{item.source_number} · {item.source_code}</td>
                <td>{item.note ?? '—'}</td><td>{remove('equivalence', item.id)}</td></tr>
            ))}
          </Table>
        )}
        {editable && units.length > 0 && equivalenceSources.length > 0 && (
          <ActionForm action={action('equivalences')} back={back} submit={t('ver.declare_equivalence')}>
            <label>{t('ver.unit_of_version')}<select name="targetUnitId">{units.map(unit => <option key={unit.id} value={unit.id}>{unit.code}</option>)}</select></label>
            <label>{t('ver.unit_of_published')}<select name="source">{equivalenceSources.map(item => (
              <option key={item.unit_id} value={`${item.version_id}:${item.unit_id}`}>{item.label}</option>))}</select></label>
            <label className="studio-wide">{t('ver.note')}<input name="note" maxLength={1000} /></label>
          </ActionForm>
        )}
      </Panel>

      <Panel title={t('ver.simulate')} id="simulation">
        <form method="get" className="studio-form">
          <input type="hidden" name="version" value={version.id} />
          <input type="hidden" name="simuler" value="1" />
          {electives.length === 0 ? <p className="studio-wide">{t('ver.no_option')}</p> : (
            <fieldset className="studio-wide"><legend>{t('ver.options_chosen')}</legend>
              {electives.map(unit => (
                <label key={unit.id} className="studio-checkbox">
                  <input type="checkbox" name="choice" value={unit.id} defaultChecked={choices.includes(unit.id)} /> {unit.code} · {unit.title}
                </label>
              ))}
            </fieldset>
          )}
          <div className="studio-wide"><button className="action" type="submit">{t('act.simulate')}</button></div>
        </form>
        {plan && (
          <div role="status">
            <Table label={t('ver.simulated_plan')} head={[t('common.period'), t('ver.units_kept'), t('ver.credits')]}>
              {plan.periods.map(period => <tr key={period.ordinal}><td>{period.label}</td><td>{period.units.join(', ') || '—'}</td><td>{period.credits}</td></tr>)}
            </Table>
            <p><strong>Total : {plan.total} {version.credit_unit}</strong></p>
            {plan.issues.length === 0 ? <Badge tone="ok">{t('ver.plan_valid')}</Badge> : <IssueList issues={plan.issues} />}
          </div>
        )}
      </Panel>
    </main>
  );
}
