import { majorityLabels } from '@unoa/domain/governance';
import type { meetingDetails } from '@/lib/governance/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

// One meeting, for the secretary (convocation, attendance, votes, minutes) and
// for the members (agenda, conflicts, votes, appeals). The API checks every act.
type Data = Awaited<ReturnType<typeof meetingDetails>>;

export const meetingStates: Record<string, [Key, 'ok' | 'warn' | 'muted' | 'info']> = {
  draft: ['gov.state.preparing', 'warn'], convened: ['gov.state.convened', 'info'], opened: ['gov.state.in_session', 'ok'], closed: ['state.closed_f', 'muted'], archived: ['state.archived_f', 'muted'],
};
const outcomes: Record<string, Key> = { adopted: 'state.adopted_f', rejected: 'state.rejected_f', noted: 'gov.decision.noted' };
const offices: Record<string, Key> = { chair: 'office.chair', secretary: 'office.secretary', member: 'common.member', guest: 'office.guest' };

export async function MeetingView({ data, back }: { data: Data; back: string }) {
  const { moment, t } = await speak();
  const { meeting, council, rights, member } = data;
  const api = '/api/v1/gov/';
  const hidden = { meetingId: meeting.id };
  const secretary = !!rights?.secretary;
  const live = data.items.filter(item => item.withdrawn_in_version === null);
  return (
    <>
      <section className="studio-heading"><p className="eyebrow">{council.name} · {council.kind}</p><h1>{meeting.title}</h1>
        <p><Badge tone={meetingStates[meeting.state][1]}>{t(meetingStates[meeting.state][0])}</Badge>
          <span className="muted">{t('gov.meeting_line', { at: moment(meeting.scheduled_at), place: meeting.place ?? '', version: meeting.agenda_version })}</span></p>
        <p className="muted">{t('gov.quorum_line', { present: data.quorum.present, members: data.quorum.in_office, required: data.quorum.required, percent: council.quorum_percent })}{' '}
          {data.quorum.reached ? <Badge tone="ok">{t('gov.quorum_reached')}</Badge> : <Badge tone="warn">{t('gov.quorum_missed')}</Badge>} · {t(majorityLabels[council.majority])}</p></section>

      {secretary && (
        <div className="studio-actions">
          {meeting.state === 'draft' && <ActionForm inline action={api + 'convene'} back={back} hidden={hidden} submit={t('gov.send_notice')} />}
          {meeting.state === 'convened' && <ActionForm inline action={api + 'open'} back={back} hidden={hidden} submit={t('gov.open_meeting')} />}
          {meeting.state === 'opened' && <ActionForm inline action={api + 'close-meeting'} back={back} hidden={hidden} submit={t('gov.close_meeting')} />}
          {meeting.state === 'closed' && data.minutes?.signed_at && <ActionForm inline action={api + 'archive'} back={back} hidden={hidden} submit={t('gov.archive_meeting')} />}
        </div>
      )}

      <Panel title={t('gov.agenda')} id="ordre-du-jour">
        {data.items.length === 0 ? <p>{t('gov.no_item')}</p> : (
          <ol className="setup-steps">{data.items.map(item => {
            const decision = data.decisions.find(entry => entry.item_id === item.id);
            return (
              <li key={item.id} className={item.withdrawn_in_version ? 'muted' : undefined}>
                <strong>{item.title}</strong> <Badge tone="muted">{item.kind === 'vote' ? t('gov.deliberation') : t('common.information')}</Badge>
                {item.withdrawn_in_version && <Badge tone="muted">{t('gov.withdrawn_in', { version: item.withdrawn_in_version })}</Badge>}
                {item.added_in_version > 1 && <Badge tone="info">{t('gov.added_in', { version: item.added_in_version })}</Badge>}
                {item.description && <p className="muted">{item.description}</p>}
                {item.kind === 'vote' && item.vote_state !== 'pending' && <p>{t('gov.vote_tally', { for: item.votes_for, against: item.votes_against, abstain: item.votes_abstain })}
                  {item.conflicts > 0 && t('gov.conflicts_declared', { count: item.conflicts })}</p>}
                {decision && <p><Badge tone={decision.outcome === 'rejected' ? 'danger' : 'ok'}>{t(outcomes[decision.outcome])}</Badge> {decision.text}
                  {decision.effective_on && t('gov.effective_on', { date: decision.effective_on })}{decision.published_at && <Badge tone="info">{t('gov.published_lc')}</Badge>}</p>}
                <div className="studio-actions">
                  {secretary && ['draft', 'convened'].includes(meeting.state) && !item.withdrawn_in_version &&
                    <ActionForm inline action={api + 'withdraw-item'} back={back} hidden={{ ...hidden, itemId: item.id }} submit={t('gov.withdraw_item')} />}
                  {secretary && meeting.state === 'opened' && item.kind === 'vote' && item.vote_state === 'pending' && !item.withdrawn_in_version &&
                    <ActionForm inline action={api + 'open-vote'} back={back} hidden={{ ...hidden, itemId: item.id }} submit={t('gov.open_vote')} />}
                  {secretary && meeting.state === 'opened' && !decision && !item.withdrawn_in_version && (item.kind === 'information' || item.vote_state === 'open') && (
                    <ActionForm inline action={api + 'close-item'} back={back} hidden={{ ...hidden, itemId: item.id }} submit={item.kind === 'vote' ? t('gov.close_vote') : t('gov.take_note')}>
                      <input name="text" maxLength={4000} placeholder={t('gov.decision_text')} aria-label={t('gov.decision_text_for', { what: item.title })} />
                      <input name="effectiveOn" type="date" aria-label={t('common.effective_from')} />
                    </ActionForm>
                  )}
                  {member?.voting && meeting.state === 'opened' && item.vote_state === 'open' && !item.my_vote && !item.my_conflict && (['for', 'against', 'abstain'] as const).map(choice => (
                    <ActionForm key={choice} inline action={api + 'vote'} back={back} hidden={{ ...hidden, itemId: item.id, choice }}
                      submit={choice === 'for' ? t('gov.vote_for') : choice === 'against' ? t('gov.vote_against') : t('gov.abstain')} />
                  ))}
                  {item.my_vote && <Badge tone="info">{t('gov.your_vote', { choice: item.my_vote === 'for' ? t('gov.for_lc') : item.my_vote === 'against' ? t('gov.against_lc') : t('gov.abstain_lc') })}</Badge>}
                  {item.my_conflict && <Badge tone="warn">{t('gov.conflict_declared')}</Badge>}
                  {member && item.kind === 'vote' && !item.my_vote && !item.my_conflict && item.vote_state !== 'closed' && ['convened', 'opened'].includes(meeting.state) && (
                    <ActionForm inline action={api + 'conflict'} back={back} hidden={{ ...hidden, itemId: item.id }} submit={t('gov.declare_conflict')}>
                      <input name="reason" required maxLength={1000} placeholder={t('common.reason')} aria-label={t('gov.conflict_reason_for', { what: item.title })} />
                    </ActionForm>
                  )}
                  {decision && member && !data.appeals.some(appeal => appeal.decision_id === decision.id && appeal.state === 'submitted') && (
                    <ActionForm inline action={api + 'appeal'} back={back} hidden={{ ...hidden, decisionId: decision.id }} submit={t('gov.appeal_decision')}>
                      <input name="reason" required maxLength={4000} placeholder={t('gov.appeal_reason')} aria-label={t('gov.appeal_reason')} />
                    </ActionForm>
                  )}
                  {decision && rights?.publish && !decision.published_at && data.minutes?.signed_at && (
                    <ActionForm inline action={api + 'publish'} back={back} hidden={{ ...hidden, decisionId: decision.id }} submit={t('gov.publish_on_site')}>
                      <input name="summary" required maxLength={2000} placeholder={t('gov.public_summary')} aria-label={t('gov.public_summary')} defaultValue={decision.text} />
                    </ActionForm>
                  )}
                </div>
              </li>
            );
          })}</ol>
        )}
        {secretary && ['draft', 'convened'].includes(meeting.state) && (
          <Editor summary={t('gov.add_item')}>
            <ActionForm action={api + 'items'} back={back} hidden={hidden} submit={t('common.add')} confirm={meeting.state === 'convened' ? t('gov.add_item_help') : undefined}>
              <label className="studio-wide">{t('gov.item')}<input name="title" required maxLength={300} /></label>
              <label>{t('common.nature')}<select name="kind"><option value="vote">{t('gov.deliberation_vote')}</option><option value="information">{t('common.information')}</option></select></label>
              <label className="studio-wide">{t('gov.statement')}<textarea name="description" maxLength={4000} /></label>
            </ActionForm>
          </Editor>
        )}
        {live.length === 0 && meeting.state === 'draft' && <p className="muted">{t('gov.need_item')}</p>}
      </Panel>

      <Panel title={t('attendance.title')} id="presences">
        <Table label={t('attendance.title')} head={[t('common.member'), t('common.office'), t('gov.vote'), t('attendance.one'), '']}>
          {data.attendance.map(row => (
            <tr key={row.member_id}><td>{row.name ?? '—'}</td><td>{t(offices[row.office])}</td><td>{row.voting ? t('common.yes') : t('common.no')}</td>
              <td>{row.present === null ? '—' : row.present ? t('attendance.present') : t('attendance.absent')}</td>
              <td>{secretary && ['convened', 'opened'].includes(meeting.state) && (
                <ActionForm inline action={api + 'attendance'} back={back} hidden={{ ...hidden, memberId: row.member_id, present: row.present ? 'false' : 'true' }}
                  submit={row.present ? t('gov.mark_absent') : t('gov.mark_present')} />
              )}</td></tr>
          ))}
        </Table>
      </Panel>

      <Panel title={t('gov.minutes')} id="pv">
        {data.minutes ? <>
          <pre className="minutes">{data.minutes.body}</pre>
          {data.minutes.signed_at ? <p><Badge tone="ok">{t('state.signed_m')}</Badge> {t('gov.signed_by', { signer: data.minutes.signer ?? '', at: moment(data.minutes.signed_at) })} <code>{data.minutes.sha256?.slice(0, 16)}…</code>{' '}
            <a className="action" href={`/documents/acte?nature=pv&id=${meeting.id}`}>{t('doc.show_print')}</a></p>
            : <p><Badge tone="warn">{t('gov.unsigned')}</Badge></p>}
          {!data.minutes.signed_at && data.canSign && <ActionForm inline action={api + 'sign'} back={back} hidden={hidden} submit={t('gov.sign_minutes')} />}
        </> : <p>{meeting.state === 'closed' ? t('gov.minutes_todo') : t('gov.minutes_after_close')}</p>}
        {secretary && meeting.state === 'closed' && !data.minutes?.signed_at && (
          <Editor summary={data.minutes ? t('gov.edit_minutes') : t('gov.write_minutes')}>
            <ActionForm action={api + 'minutes'} back={back} hidden={hidden} submit={t('common.save')}>
              <label className="studio-wide">{t('doc.body')}<textarea name="body" required rows={10} maxLength={60000} defaultValue={data.minutes?.body ?? [
                `${council.name} — ${meeting.title}`, t('gov.minutes_sitting', { at: moment(meeting.scheduled_at), place: meeting.place ?? '' }),
                t('gov.minutes_present', { names: data.attendance.filter(row => row.present).map(row => row.name).join(', ') }), '',
                ...data.items.filter(item => !item.withdrawn_in_version).map((item, index) => {
                  const decision = data.decisions.find(entry => entry.item_id === item.id);
                  return t('gov.minutes_item', { index: index + 1, title: item.title, decision: decision ? t('gov.minutes_decision', { outcome: t(outcomes[decision.outcome]), for: decision.votes_for, against: decision.votes_against, abstain: decision.votes_abstain, text: decision.text }) : '' });
                })].join('\n')} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      {(data.documents.length > 0 || secretary) && (
        <Panel title={t('common.documents')} id="documents">
          {data.documents.length === 0 ? <p>{t('empty.no_document')}</p> : <ul>{data.documents.map(item => <li key={item.id}><a href={item.url} rel="noopener noreferrer">{item.title}</a></li>)}</ul>}
          {secretary && <ActionForm inline action={api + 'documents'} back={back} hidden={hidden} submit={t('gov.add_link')}>
            <input name="title" required maxLength={200} placeholder={t('common.title')} aria-label={t('gov.document_title')} />
            <input name="url" type="url" required maxLength={2000} placeholder="https://…" aria-label={t('gov.document_url')} /></ActionForm>}
        </Panel>
      )}

      {data.appeals.length > 0 && (
        <Panel title={t('gov.appeals')} id="recours">
          <ul>{data.appeals.map(appeal => <li key={appeal.id}>{moment(appeal.filed_at)} — {appeal.reason} — <strong>{appeal.state === 'submitted' ? t('gov.appeal_pending') : appeal.state === 'granted' ? t('gov.appeal_granted') : t('gov.rejected_lc')}</strong>
            {appeal.ruling && ' : ' + appeal.ruling}
            {rights?.publish && appeal.state === 'submitted' && (
              <ActionForm inline action={api + 'rule-appeal'} back={back} hidden={{ ...hidden, appealId: appeal.id }} submit={t('act.decide')}>
                <select name="ruling" aria-label={t('gov.appeal_outcome')}><option value="upheld">{t('act.uphold')}</option><option value="granted">{t('gov.grant_appeal')}</option></select>
                <input name="note" required maxLength={2000} placeholder={t('common.reason')} aria-label={t('gov.appeal_outcome_reason')} />
              </ActionForm>
            )}</li>)}</ul>
        </Panel>
      )}
    </>
  );
}
