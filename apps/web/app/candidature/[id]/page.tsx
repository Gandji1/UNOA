import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { scopeIdFormat } from '@/lib/iam/settings';
import { applicationView } from '@/lib/admissions/store';
import { ActionForm, Badge, Hidden, Panel, Table } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';
import { applicationStates, decisionLabels, documentStates } from '../labels';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('cand.title') };
}
export const dynamic = 'force-dynamic';

export default async function Candidature({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const { moment, t } = await speak();
  const { id } = await params;
  if (!scopeIdFormat.test(id)) notFound();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const view = await applicationView(settings, actor, id).catch(refusedAs(null));
  if (!view || !view.own) notFound();
  const { application, round } = view;
  const back = `/candidature/${application.id}`;
  const api = `/api/v1/admissions/applications/${application.id}/`;
  const editable = ['draft', 'incomplete'].includes(application.state);
  const openRequests = view.requests.filter(item => !item.answered_at);
  const last = view.decisions.at(-1);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/candidature">{t('cand.mine')}</a> › <span aria-current="page">{round.program_code}</span></nav>
      <section className="studio-heading">
        <p className="eyebrow">{round.label} · {round.owner_label}</p>
        <h1>{round.program_title}</h1>
        <p><Badge tone={applicationStates[application.state][1]}>{t(applicationStates[application.state][0])}</Badge>
          {application.receipt && <Badge tone="muted">{t('cand.receipt_badge', { receipt: application.receipt })}</Badge>}
          <span className="muted">{t('cand.closes_line', { at: moment(round.closes_at) })}</span></p>
      </section>
      <Notice t={t} error={search.error} message={search.message} />
      {round.instructions && <p className="card-note">{round.instructions}</p>}
      {openRequests.map(item => <p key={item.id} className="studio-notice" role="alert">{t('cand.supplement_asked', { at: moment(item.requested_at), message: item.message })}</p>)}

      <Panel title={t('cand.form')} id="formulaire">
        {editable ? (
          <ActionForm action={api + 'answers'} back={back} submit={t('act.save_draft')}>
            {round.form.map(field => {
              const name = 'f_' + field.key;
              const value = application.answers[field.key] ?? '';
              return (
                <label key={field.key} className={field.type === 'textarea' ? 'studio-wide' : undefined}>
                  {field.label}{field.required ? ' *' : ''}
                  {field.type === 'textarea' ? <textarea name={field.key} defaultValue={value} required={field.required} maxLength={4000} id={name} />
                    : field.type === 'choice' ? (
                      <select name={field.key} defaultValue={value} required={field.required} id={name}>
                        <option value="">—</option>{field.choices.map(choice => <option key={choice}>{choice}</option>)}
                      </select>
                    ) : <input name={field.key} id={name} defaultValue={value} required={field.required}
                      type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : field.type === 'email' ? 'email' : 'text'} maxLength={500} />}
                </label>
              );
            })}
          </ActionForm>
        ) : (
          <section className="facts">{round.form.map(field => <div key={field.key}><span>{field.label}</span><strong>{application.answers[field.key] || '—'}</strong></div>)}</section>
        )}
      </Panel>

      <Panel title={t('cand.documents')} id="pieces">
        {round.documents.length === 0 ? <p>{t('cand.no_document_asked')}</p> : (
          <Table label={t('common.pieces')} head={[t('common.piece'), t('cand.format'), t('cand.filing'), t('cand.check'), editable ? t('act.deposit') : '']}>
            {round.documents.map(rule => {
              const doc = view.documents.find(item => item.document_key === rule.key);
              return (
                <tr key={rule.key}>
                  <td>{rule.label}{rule.required ? ' *' : ''}</td>
                  <td>{rule.formats.join(', ')} · {rule.maxKb} Ko max.</td>
                  <td>{doc ? <a href={`/api/v1/admissions-documents/${doc.id}`}>{doc.filename}</a> : '—'}</td>
                  <td>{doc ? <><Badge tone={documentStates[doc.state][1]}>{t(documentStates[doc.state][0])}</Badge>{doc.note && <span className="muted"> {doc.note}</span>}</> : '—'}</td>
                  <td>{editable && (
                    <form method="post" action={api + 'documents'} encType="multipart/form-data" className="studio-inline">
                      <Hidden values={{ return: back, key: rule.key }} />
                      <input type="file" name="file" required aria-label={t('cand.file_prefix') + rule.label}
                        accept={rule.formats.map(format => '.' + format).join(',')} />
                      <button className="secondary" type="submit">{t('act.deposit')}</button>
                    </form>
                  )}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>

      {editable && (
        <Panel title={t('cand.file_filing')} id="depot">
          {view.completeness.complete ? <p>{t('cand.complete')}</p> : (
            <p className="studio-notice">{t('cand.missing_items', { items: [...view.completeness.missingFields, ...view.completeness.missingDocuments].join(', ') })}</p>
          )}
          <ActionForm inline action={api + 'submit'} back={back} submit={application.state === 'incomplete' ? t('cand.refile') : t('cand.file_it')} />
        </Panel>
      )}

      {view.interviews.length > 0 && (
        <Panel title={t('cand.summons')} id="convocations">
          <ul>{view.interviews.map(item => <li key={item.id}>{item.kind} — {moment(item.scheduled_at)} — {item.place}</li>)}</ul>
        </Panel>
      )}

      {view.decisions.length > 0 && (
        <Panel title={t('cand.decisions')} id="decisions">
          <ul>{view.decisions.map(item => (
            <li key={item.id}><strong>{t(decisionLabels[item.decision])}</strong> le {moment(item.decided_at)} — {item.reason}
              {item.conditions && <p>Conditions : {item.conditions}</p>}</li>
          ))}</ul>
          {application.state === 'decided' && last && ['admitted', 'conditional'].includes(last.decision) && (
            <div className="studio-actions">
              <ActionForm inline action={api + 'accept'} back={back} submit={t('cand.accept')} />
              <ActionForm inline action={api + 'decline'} back={back} submit={t('cand.decline')} />
            </div>
          )}
          {application.state === 'decided' && !view.appeals.some(item => item.state === 'submitted') && (
            <ActionForm action={api + 'appeal'} back={back} submit={t('cand.appeal')}>
              <label className="studio-wide">{t('cand.appeal_reason')}<textarea name="reason" required maxLength={4000} /></label>
            </ActionForm>
          )}
        </Panel>
      )}

      {view.appeals.length > 0 && (
        <Panel title={t('cand.appeals')} id="recours">
          <ul>{view.appeals.map(item => <li key={item.id}>{moment(item.filed_at)} — {item.reason} — <strong>{
            item.state === 'submitted' ? t('cand.appeal_pending') : item.state === 'granted' ? t('cand.appeal_granted') : t('cand.dismissed')}</strong>{item.ruling && ' : ' + item.ruling}</li>)}</ul>
        </Panel>
      )}

      {['draft', 'submitted', 'incomplete', 'review'].includes(application.state) && (
        <ActionForm inline action={api + 'withdraw'} back={back} submit={t('cand.withdraw')} confirm={t('cand.withdraw_warning')} />
      )}
    </main>
  );
}
