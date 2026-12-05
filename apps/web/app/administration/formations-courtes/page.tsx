import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { enrollmentStates, modalityLabels, rplStates, shortContexts, shortOverview } from '@/lib/short/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('nav.short_programs') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/formations-courtes';
const api = '/api/v1/short/';
const courseStates: Record<string, [Key, 'warn' | 'ok' | 'muted']> = { draft: ['state.draft', 'warn'], published: ['state.published_f', 'ok'], archived: ['state.archived_f', 'muted'] };

export default async function ShortAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { format, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await shortOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('nav.short_programs')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('nav.short_programs')}</span>}</nav>;
  if (!data) {
    const scopes = await shortContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('nav.short_programs')}</h1><p>{t('thes.pick_scope')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  const published = data.courses.filter(course => course.state === 'published');
  const completers: [string, string][] = [];
  for (const item of data.enrollments) if (item.state === 'completed' && !completers.some(([id]) => id === item.account_id)) completers.push([item.account_id, item.name ?? item.account_id.slice(0, 8)]);
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('cpd.eyebrow')}</p><h1>Formations courtes — {data.scope.label}</h1>
        <p>{t('cpd.lead')}</p></section>
      {notice}

      <Panel title={t('cat.title')} id="catalogue">
        {data.courses.length === 0 ? <p>{t('cpd.no_course')}</p> : data.courses.map(course => {
          const modules = data.modules.filter(module => module.course_id === course.id);
          return (
            <section key={course.id} className="studio-panel">
              <h3>{course.title} <Badge tone={courseStates[course.state][1]}>{t(courseStates[course.state][0])}</Badge></h3>
              <p className="muted">{t('cpd.course_line', { code: course.code, hours: format.number(Number(course.duration_hours)), threshold: format.number(Number(course.pass_threshold)), credential: course.credential ? t('cpd.credential_is', { label: course.credential }) : t('cpd.no_credential') })}
                {course.competencies.length ? ` · ${course.competencies.join(', ')}` : ''}</p>
              <ol>{modules.map(module => <li key={module.id}>{module.title} ({Number(module.hours)} h){module.content ? t('cpd.reused_content', { content: module.content, licence: module.licence ?? '' }) : ''}</li>)}</ol>
              {can.manage && course.state === 'draft' && (
                <Editor summary={t('cpd.add_module')}>
                  <ActionForm action={api + 'modules'} back={back} hidden={{ courseId: course.id }} submit={t('common.add')}>
                    <label>{t('cpd.module')}<input name="title" required maxLength={200} /></label>
                    <label>{t('staff.hours')}<input name="hours" required inputMode="decimal" /></label>
                    <label>{t('cpd.competences')}<input name="competencies" maxLength={1000} /></label>
                    <label>{t('cpd.reused_content')}<select name="contentVersionId"><option value="">—</option>{data.contents.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
                    <label>{t('cpd.reuse_licence')}<input name="licence" maxLength={500} /></label>
                  </ActionForm>
                </Editor>
              )}
              <div className="studio-actions">
                {can.approve && course.state === 'draft' && course.author_id !== actor && <ActionForm inline action={api + 'publish'} back={back} hidden={{ courseId: course.id }} submit={t('common.publish')} />}
                {can.approve && course.state === 'published' && <ActionForm inline action={api + 'archive'} back={back} hidden={{ courseId: course.id }} submit={t('act.archive')} />}
              </div>
            </section>
          );
        })}
        {can.manage && (
          <Editor summary={t('cpd.new_course')}>
            <ActionForm action={api + 'courses'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('common.save')}>
              <label>{t('common.code')}<input name="code" required maxLength={32} /></label>
              <label>{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label>{t('cpd.total_hours')}<input name="durationHours" required inputMode="decimal" /></label>
              <label>{t('cpd.pass_threshold')}<input name="passThreshold" inputMode="numeric" defaultValue="50" /></label>
              <label>{t('cpd.document_issued')}<select name="credentialTypeId"><option value="">—</option>{data.types.filter(type => type.eligibility === 'short_completion').map(type => <option key={type.id} value={type.id}>{type.label}</option>)}</select></label>
              <label>{t('cpd.audience')}<input name="audience" maxLength={500} /></label>
              <label className="studio-wide">{t('cpd.competences')}<input name="competencies" maxLength={2000} /></label>
              <label className="studio-wide">{t('common.description')}<textarea name="description" required maxLength={6000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('cpd.sessions')} id="sessions">
        {can.manage && published.length > 0 && (
          <Editor summary={t('cpd.new_session')}>
            <ActionForm action={api + 'sessions'} back={back} submit={t('cpd.open_session')}>
              <label>{t('cpd.course')}<select name="courseId">{published.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
              <label>{t('common.label')}<input name="label" required maxLength={160} /></label>
              <label>{t('common.modality')}<select name="modality">{Object.entries(modalityLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
              <label>{t('common.start')}<input type="date" name="startsOn" required /></label>
              <label>{t('common.end')}<input type="date" name="endsOn" required /></label>
              <label>{t('cpd.capacity')}<input name="capacity" inputMode="numeric" /></label>
              <label>{t('cpd.price_optional')}<select name="priceRuleId"><option value="">{t('cpd.free')}</option>{data.rules.map(rule => <option key={rule.id} value={rule.id}>{rule.label}</option>)}</select></label>
              <label>{t('cpd.client_only')}<select name="clientId"><option value="">{t('cpd.public_session')}</option>{data.clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label>
            </ActionForm>
          </Editor>
        )}
        {data.sessions.length === 0 ? <p>{t('cpd.no_session')}</p> : data.sessions.map(session => {
          const course = data.courses.find(item => item.id === session.course_id);
          const modules = data.modules.filter(module => module.course_id === session.course_id);
          const enrolled = data.enrollments.filter(item => item.session_id === session.id);
          return (
            <section key={session.id} className="studio-panel">
              <h3>{course?.title} — {session.label}</h3>
              <p className="muted">{t(modalityLabels[session.modality])} · {session.starts_on} → {session.ends_on}{session.capacity ? ` · ${enrolled.length}/${session.capacity}` : ''}{session.client ? ` · client : ${session.client}` : ' · publique'}</p>
              {can.clients && session.client_id && (
                <ActionForm inline action={api + 'enrol-employees'} back={back} hidden={{ sessionId: session.id, clientId: session.client_id }} submit={t('cpd.enrol_staff')}>
                  <label>{t('cpd.staff_addresses')}<input name="emails" required maxLength={8000} /></label>
                </ActionForm>
              )}
              {enrolled.length > 0 && (
                <Table label={'Inscrits — ' + session.label} head={[t('cpd.learner'), t('common.state'), t('cpd.module_result'), t('cpd.conclusion')]}>
                  {enrolled.map(item => <tr key={item.id}><td>{item.name}{item.client ? <><br /><span className="muted">{item.client}</span></> : null}</td>
                    <td>{t(enrollmentStates[item.state])}{item.certificate ? <><br /><span className="muted">{item.certificate}</span></> : null}</td>
                    <td>{item.state === 'enrolled' && can.train && modules.length > 0 && (
                      <ActionForm inline action={api + 'results'} back={back} hidden={{ enrollmentId: item.id }} submit={t('common.save')}>
                        <label>{t('cpd.module')}<select name="moduleId">{modules.map(module => <option key={module.id} value={module.id}>{module.title}</option>)}</select></label>
                        <label>{t('cpd.score')}<input name="score" required inputMode="numeric" /></label>
                        <label>{t('common.evidence')}<input name="evidence" required maxLength={2000} /></label>
                      </ActionForm>
                    )}</td>
                    <td>{item.state === 'enrolled' && can.train && <ActionForm inline action={api + 'conclude'} back={back} hidden={{ enrollmentId: item.id }} submit={t('cpd.conclude')} />}
                      {item.state === 'completed' && !item.certificate && can.manage && course?.credential && <ActionForm inline action={api + 'certify'} back={back} hidden={{ enrollmentId: item.id }} submit={t('cpd.prepare_certificate')} />}</td></tr>)}
                </Table>
              )}
            </section>
          );
        })}
      </Panel>

      <Panel title={t('cpd.clients')} id="clients">
        {data.clients.length === 0 ? <p>{t('cpd.no_client')}</p> : <ul>{data.clients.map(client => <li key={client.id}>{client.name}{client.registration ? ` (${client.registration})` : ''} — contact : {client.contact}</li>)}</ul>}
        {can.clients && (
          <Editor summary={t('cpd.new_client')}>
            <ActionForm action={api + 'clients'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('cpd.save_client')}>
              <label>{t('cpd.legal_name')}<input name="name" required maxLength={200} /></label>
              <label>{t('cpd.legal_id')}<input name="registration" maxLength={80} /></label>
              <label>{t('cpd.contact_address')}<input type="email" name="contactEmail" required maxLength={254} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('cpd.pathways')} id="parcours">
        {data.stacks.length === 0 ? <p>{t('cpd.no_pathway')}</p> : <ul>{data.stacks.map(stack => <li key={stack.id}>{stack.title} — {stack.course_ids.map(id => data.courses.find(course => course.id === id)?.title).join(' + ')} → {stack.credential}
          {can.manage && (
            <ActionForm inline action={api + 'certify-stack'} back={back} hidden={{ stackId: stack.id }} submit={t('cpd.prepare_badge')}>
              <label>{t('cpd.learner')}<select name="accountId">{completers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
            </ActionForm>
          )}</li>)}</ul>}
        {can.manage && published.length >= 2 && (
          <Editor summary={t('cpd.new_pathway')}>
            <ActionForm action={api + 'stacks'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('cpd.save_pathway')}>
              <label>{t('common.title')}<input name="title" required maxLength={200} /></label>
              <label>{t('cpd.badge_issued')}<select name="credentialTypeId">{data.types.filter(type => type.eligibility === 'stack_completion').map(type => <option key={type.id} value={type.id}>{type.label}</option>)}</select></label>
              <fieldset className="studio-wide"><legend>{t('cpd.required_courses')}</legend>
                {published.map(course => <label key={course.id} className="studio-check"><input type="checkbox" name="courseIds" value={course.id} /> {course.title}</label>)}</fieldset>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('cpd.recognition')} id="acquis">
        {data.rpl.length === 0 ? <p>{t('empty.no_request')}</p> : data.rpl.map(item => (
          <section key={item.id} className="studio-panel">
            <p><strong>{item.name}</strong> — {item.target} <Badge tone={item.state === 'accepted' ? 'ok' : item.state === 'rejected' ? 'danger' : 'warn'}>{t(rplStates[item.state])}</Badge></p>
            <p>{item.experience}</p>{item.decision && <p className="muted">{item.decision}</p>}
            {can.rpl && ['submitted', 'in_review'].includes(item.state) && item.account_id !== actor && (
              <ActionForm action={api + 'decide-rpl'} back={back} hidden={{ rplId: item.id }} submit={t('act.decide')}>
                <label>{t('cpd.decision')}<select name="decision"><option value="in_review">{t('cpd.start_review')}</option><option value="accepted">{t('cpd.recognised')}</option><option value="partially_accepted">{t('cpd.partly_recognised')}</option><option value="rejected">{t('cpd.not_recognised')}</option></select></label>
                <label className="studio-wide">{t('cpd.reason_required')}<textarea name="reason" maxLength={4000} /></label>
              </ActionForm>
            )}
          </section>
        ))}
      </Panel>

      <Panel title={t('cpd.participation_quality')} id="rapport" actions={<a className="secondary" href={`${api}report?scopeId=${data.scope.id}`}>{t('cpd.export_csv')}</a>}>
        {data.report.length === 0 ? <p>{t('empty.no_data')}</p> : (
          <Table label={t('cpd.participation')} head={[t('cpd.course'), t('cpd.enrolled'), t('cpd.passed'), t('cpd.not_passed'), t('cpd.withdrawals'), t('cpd.satisfaction')]}>
            {data.report.map(row => <tr key={row.course_id}><td>{row.title}</td><td>{row.enrolled}</td><td>{row.completed}</td><td>{row.not_passed}</td><td>{row.withdrawn}</td>
              <td>{row.rating ? `${row.rating} / 5 (${row.ratings} avis)` : '—'}</td></tr>)}
          </Table>
        )}
      </Panel>
    </main>
  );
}
