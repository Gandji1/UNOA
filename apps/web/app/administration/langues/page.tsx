import type { Metadata } from 'next';
import type { Key } from '@unoa/domain/i18n';
import { languageContexts, languageOverview, periodKinds, dayKinds } from '@/lib/i18n/store';
import { speak } from '@/lib/i18n/locale';
import { Crumbs, Notice } from '@/lib/i18n/ui';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('i18n.title') };
}

const api = '/api/v1/i18n/';
const periodKeys: Record<string, Key> = {
  semester: 'i18n.period.semester', term: 'i18n.period.term', session: 'i18n.period.session',
  break: 'i18n.period.break', exams: 'i18n.period.exams', registration: 'i18n.period.registration',
};
const dayKeys: Record<string, Key> = {
  holiday: 'i18n.kind.holiday', closure: 'i18n.kind.closure', exam_free: 'i18n.kind.exam_free',
};
const yearStateKeys: Record<string, Key> = {
  draft: 'manage.state.draft', published: 'manage.state.published', closed: 'manage.state.closed',
};

export default async function Langues({ searchParams }: {
  searchParams: Promise<{ scope?: string; langue?: string; q?: string; error?: string; message?: string }>;
}) {
  const { settings, actor } = await learner();
  const [search, { t, tn, format }] = await Promise.all([searchParams, speak()]);
  const scopes = await languageContexts(settings, actor);
  const current = search.scope ?? scopes[0]?.id;
  const data = current
    ? await languageOverview(settings, actor, current, search.langue ?? '', search.q ?? '').catch(refusedAs(null))
    : null;

  if (!data) {
    return (
      <main id="contenu" className="studio">
        <Crumbs t={t} trail={[{ href: '/administration', label: t('admin.title') }]} current={t('i18n.title')} />
        <section className="studio-heading"><h1>{t('i18n.title')}</h1></section>
        <p className="studio-notice" role="alert">{t('admin.no_admin_role')}</p>
      </main>
    );
  }

  const back = `/administration/langues?scope=${data.scope.id}&langue=${data.editing}${search.q ? '&q=' + encodeURIComponent(search.q) : ''}`;
  const hidden = { scopeId: data.scope.id };
  const can = data.rights.write;
  const addable = data.locales.filter(row => row.shipped && row.active && !data.offered.some(entry => entry.own && entry.language === row.code));
  const baseName = data.locales.find(row => row.is_base)?.endonym ?? '';

  return (
    <main id="contenu" className="studio">
      <Crumbs t={t} trail={[{ href: '/administration', label: t('admin.title') }]} current={t('i18n.title')} />
      <section className="studio-heading"><p className="eyebrow">{data.scope.label}</p><h1>{t('i18n.title')}</h1>
        <p>{t('i18n.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message}  />

      {scopes.length > 1 && (
        <form method="get" action="/administration/langues" className="studio-inline">
          <label>{t('admin.console')}<select name="scope" defaultValue={data.scope.id}>
            {scopes.map(scope => <option key={scope.id} value={scope.id}>{scope.label}</option>)}</select></label>
          <button className="secondary" type="submit">{t('common.open')}</button>
        </form>
      )}

      <Panel title={t('i18n.offered')} id="langues">
        <p className="studio-help">{t('i18n.offered_help')}</p>
        <Table label={t('i18n.offered')} head={[t('common.language'), t('i18n.default_language'), t('common.actions')]}>
          {data.offered.map(item => (
            <tr key={item.language}>
              <td><strong>{item.endonym}</strong> <span className="muted">({item.language})</span>
                {!item.own && <> <Badge tone="muted">{t('i18n.inherited_from', { scope: data.scope.label })}</Badge></>}</td>
              <td>{item.is_default ? <Badge tone="ok">{t('i18n.default_language')}</Badge> : '—'}</td>
              <td>{can && item.own && <>
                {!item.is_default && <ActionForm inline action={api + 'default-language'} back={back}
                  hidden={{ ...hidden, language: item.language }} submit={t('i18n.set_default')} />}
                <ActionForm inline action={api + 'withdraw-language'} back={back}
                  hidden={{ ...hidden, language: item.language }} submit={t('i18n.remove_language')} />
              </>}</td>
            </tr>
          ))}
        </Table>
        {can && addable.length > 0 && (
          <ActionForm action={api + 'offer-language'} back={back} hidden={hidden} submit={t('i18n.add_language')}>
            <label>{t('common.language')}<select name="language">
              {addable.map(row => <option key={row.code} value={row.code}>{row.endonym} ({row.code})</option>)}</select></label>
          </ActionForm>
        )}
      </Panel>

      <Panel title={t('i18n.languages_platform')} id="plateforme">
        <p className="studio-help">{t('i18n.languages_platform_help')}</p>
        <Table label={t('i18n.languages_platform')}
          head={[t('i18n.endonym'), t('i18n.english_name'), t('common.language'), t('i18n.active'), t('common.state')]}>
          {data.locales.map(row => (
            <tr key={row.code}>
              <td>{row.endonym}{row.is_base && <> <Badge tone="info">{t('i18n.base_language')}</Badge></>}</td>
              <td>{row.english_name}</td><td><code>{row.code}</code></td>
              <td>{row.active ? t('common.yes') : t('common.no')}</td>
              <td>{!row.shipped ? <Badge tone="danger">{t('i18n.not_shipped')}</Badge>
                : row.missing === 0 ? <Badge tone="ok">{t('i18n.complete')}</Badge>
                  : <Badge tone="warn">{tn('i18n.incomplete', row.missing)}</Badge>}</td>
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel title={t('i18n.dictionary')} id="mots" actions={
        <form method="get" action="/administration/langues" className="studio-inline">
          <input type="hidden" name="scope" value={data.scope.id} />
          <label>{t('common.language')}<select name="langue" defaultValue={data.editing}>
            {data.locales.filter(row => row.shipped).map(row => <option key={row.code} value={row.code}>{row.endonym}</option>)}</select></label>
          <label>{t('i18n.search_keys')}<input name="q" defaultValue={search.q ?? ''} maxLength={80} /></label>
          <button className="secondary" type="submit">{t('common.search')}</button>
        </form>
      }>
        <p className="studio-help">{t('i18n.dictionary_help')}</p>
        <p className="studio-help">{data.fallbacks === 0
          ? t('i18n.no_fallback')
          : t('i18n.fallbacks', { language: baseName }) + ' — ' + tn('i18n.incomplete', data.fallbacks) + '. ' + t('i18n.fallbacks_help')}</p>
        {data.matched > data.words.length && (
          <p className="studio-help">{t('i18n.truncated', { shown: data.words.length, total: data.matched })}</p>
        )}
        <Table label={t('i18n.dictionary')} head={[t('i18n.key'), t('i18n.shipped'), t('i18n.yours'), t('common.actions')]}>
          {data.words.map(word => (
            <tr key={word.key}>
              <td><code>{word.key}</code>{word.falls && <> <Badge tone="warn">{t('i18n.fallbacks', { language: baseName })}</Badge></>}</td>
              <td>{word.shipped}</td>
              <td>{word.value ?? '—'}{word.note && <p className="muted">{word.note}</p>}
                {word.value !== null && !word.own && <> <Badge tone="muted">{t('i18n.inherited_from', { scope: data.scope.label })}</Badge></>}</td>
              <td>{can && <>
                <Editor summary={t('common.edit')}>
                  <ActionForm action={api + 'word'} back={back}
                    hidden={{ ...hidden, language: data.editing, key: word.key }} submit={t('common.save')}>
                    <label className="studio-wide">{t('i18n.yours')}
                      <input name="value" required maxLength={2000} defaultValue={word.value ?? word.shipped} /></label>
                    <label className="studio-wide">{t('i18n.note')}<input name="note" maxLength={500} defaultValue={word.note ?? ''} /></label>
                  </ActionForm>
                </Editor>
                {word.own && <ActionForm inline action={api + 'restore-word'} back={back}
                  hidden={{ ...hidden, language: data.editing, key: word.key }} submit={t('i18n.restore')} />}
              </>}</td>
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel title={t('i18n.calendar')} id="annee">
        {can && (
          <Editor summary={t('i18n.calendar_add')}>
            <ActionForm action={api + 'open-year'} back={back} hidden={hidden} submit={t('i18n.calendar_add')}>
              <label>{t('i18n.calendar_year')}<input name="academicYear" required placeholder="2027-2028" pattern="[0-9]{4}-[0-9]{4}" /></label>
              <label>{t('i18n.calendar_label')}<input name="label" required maxLength={160} /></label>
              <label>{t('i18n.calendar_from')}<input type="date" name="startsOn" required /></label>
              <label>{t('i18n.calendar_to')}<input type="date" name="endsOn" required /></label>
              <label>{t('common.time_zone')}<select name="timeZone" defaultValue="UTC">
                {Intl.supportedValuesOf('timeZone').map(zone => <option key={zone} value={zone}>{zone}</option>)}</select></label>
            </ActionForm>
          </Editor>
        )}
        {data.calendars.length === 0 ? <p className="card-note">{t('common.nothing_yet')}</p> : data.calendars.map(calendar => (
          <section key={calendar.id} className="studio-panel">
            <h3>{calendar.label} <Badge tone={calendar.state === 'published' ? 'ok' : calendar.state === 'closed' ? 'muted' : 'warn'}>
              {t(yearStateKeys[calendar.state])}</Badge></h3>
            <p className="muted">{calendar.academic_year} · {format.day(calendar.starts_on)} → {format.day(calendar.ends_on)} · {calendar.time_zone}</p>
            {calendar.periods.length > 0 && (
              <Table label={calendar.label} head={[t('i18n.period_kind'), t('i18n.calendar_label'), t('i18n.calendar_from'), t('i18n.calendar_to'), '']}>
                {calendar.periods.map(period => (
                  <tr key={period.id}>
                    <td>{t(periodKeys[period.kind])}</td><td>{period.label}</td>
                    <td>{format.day(period.starts_on)}</td><td>{format.day(period.ends_on)}</td>
                    <td>{can && <ActionForm inline action={api + 'remove-period'} back={back}
                      hidden={{ ...hidden, periodId: period.id }} submit={t('common.remove')} />}</td>
                  </tr>
                ))}
              </Table>
            )}
            {can && <>
              <Editor summary={t('i18n.period_add')}>
                <ActionForm action={api + 'period'} back={back} hidden={{ ...hidden, calendarId: calendar.id }} submit={t('i18n.period_add')}>
                  <label>{t('i18n.period_kind')}<select name="kind">
                    {periodKinds.map(kind => <option key={kind} value={kind}>{t(periodKeys[kind])}</option>)}</select></label>
                  <label>{t('i18n.calendar_label')}<input name="label" required maxLength={160} /></label>
                  <label>{t('i18n.calendar_from')}<input type="date" name="startsOn" required /></label>
                  <label>{t('i18n.calendar_to')}<input type="date" name="endsOn" required /></label>
                </ActionForm>
              </Editor>
              <div className="studio-actions">
                {calendar.state === 'draft' && <ActionForm inline action={api + 'year-state'} back={back}
                  hidden={{ ...hidden, calendarId: calendar.id, state: 'published' }} submit={t('common.publish')} />}
                {calendar.state === 'published' && <ActionForm inline action={api + 'year-state'} back={back}
                  hidden={{ ...hidden, calendarId: calendar.id, state: 'closed' }} submit={t('manage.close_paper')} />}
              </div>
            </>}
          </section>
        ))}
      </Panel>

      <Panel title={t('i18n.non_working')} id="jours">
        <p className="studio-help">{t('i18n.non_working_help')}</p>
        {data.days.length === 0 ? <p className="card-note">{t('common.nothing_yet')}</p> : (
          <Table label={t('i18n.non_working')}
            head={[t('common.date'), t('i18n.calendar_label'), t('i18n.period_kind'), t('i18n.non_working_recurring'), '']}>
            {data.days.map(item => (
              <tr key={item.id}>
                <td>{format.day(item.day)}</td>
                <td>{item.label}{!item.own && <> <Badge tone="muted">{t('i18n.inherited_from', { scope: data.scope.label })}</Badge></>}</td>
                <td>{t(dayKeys[item.kind])}</td>
                <td>{item.recurring ? t('common.yes') : t('common.no')}</td>
                <td>{can && item.own && <ActionForm inline action={api + 'remove-day'} back={back}
                  hidden={{ ...hidden, dayId: item.id }} submit={t('common.remove')} />}</td>
              </tr>
            ))}
          </Table>
        )}
        {can && (
          <Editor summary={t('i18n.non_working_add')}>
            <ActionForm action={api + 'non-working-day'} back={back} hidden={hidden} submit={t('i18n.non_working_add')}>
              <label>{t('common.date')}<input type="date" name="day" required /></label>
              <label>{t('i18n.calendar_label')}<input name="label" required maxLength={160} /></label>
              <label>{t('i18n.period_kind')}<select name="kind">
                {dayKinds.map(kind => <option key={kind} value={kind}>{t(dayKeys[kind])}</option>)}</select></label>
              <label className="studio-check"><input type="checkbox" name="recurring" /> {t('i18n.non_working_recurring')}</label>
            </ActionForm>
          </Editor>
        )}
      </Panel>
    </main>
  );
}
