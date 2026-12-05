import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { catalogue, configurationDetails, readableScopes, scopeTypes } from '@/lib/config/store';
import { configKey } from '@/lib/config/validation';
import { Problem, utcTime } from '@/lib/shared/validation';
import { DefinitionEditor, DraftEditor, formatValue, kindLabels, stateLabels, VersionAction } from './components';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('conf.title') };
}
export const dynamic = 'force-dynamic';

const path = '/administration/parametres';
const formErrors: Record<string, Key> = {
  '400': 'form.check_fields',
  '403': 'common.action_denied',
  '404': 'config.no_version',
  '409': 'config.stale',
  '413': 'error.413',
  '422': 'config.check_value',
  '503': 'config.unavailable',
};

type Search = Record<string, string | string[] | undefined>;
const stringField = (value: Search[string]) => typeof value === 'string' ? value : '';
const isScope = (value: string) => scopeIdFormat.test(value);

function studioUrl(fields: Record<string, string>) {
  return path + '?' + new URLSearchParams(fields).toString();
}

function effectiveDate(value: string) {
  try {
    return utcTime(value);
  } catch {
    return new Date().toISOString();
  }
}

export default async function Configuration({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const userToken = (await cookies()).get(cookieName(settings, 'session'))?.value;
  const actor = await sessionAccount(settings, userToken).catch(() => null);
  if (!actor) redirect('/connexion');

  const search = await searchParams;
  const scopeAfter = stringField(search.scopeAfter);
  const keyAfter = stringField(search.keyAfter);
  const at = effectiveDate(stringField(search.at));
  const scopes = await readableScopes(settings, actor, isScope(scopeAfter) ? scopeAfter : undefined);
  const scopeOptions = scopes.slice(0, 50);
  const selected = stringField(search.scope);
  const selectedScopeId = isScope(selected) ? selected : scopeOptions[0]?.id;

  if (!selectedScopeId) {
    return (
      <main id="contenu">
        <a href="/espace">{t('nav.my_space')}</a>
        <section className="account-panel">
          <h1>{t('conf.title')}</h1>
          <p>{scopeAfter ? t('terr.no_more_scope') : t('conf.no_scope')}</p>
          {scopeAfter && <p><a href={path}>{t('terr.back_to_first')}</a></p>}
        </section>
      </main>
    );
  }

  const result = await catalogue(settings, actor, selectedScopeId,
    keyAfter.length <= 96 && configKey.test(keyAfter) ? keyAfter : undefined)
      .catch(error => {
        if (error instanceof Problem && error.status === 403) return null;
        throw error;
      });
  if (!result) {
    return (
      <main id="contenu">
        <section className="account-panel">
          <h1>{t('conf.title')}</h1>
          <p>{t('common.scope_unreachable')}</p>
          <p><a href={path}>{t('terr.pick_allowed_scope')}</a></p>
        </section>
      </main>
    );
  }
  const { scope, definitions } = result;
  const scopeChoices = scopeOptions.some(option => option.id === scope.id) ? scopeOptions : [scope, ...scopeOptions];
  const items = definitions.slice(0, 24);
  const key = stringField(search.key);
  const preview = stringField(search.preview);
  const before = Number(stringField(search.before));
  const historyCursor = Number.isInteger(before) && before > 0 && before <= 2_147_483_647 ? before : undefined;
  const readDetails = (parameterKey: string) =>
    configurationDetails(settings, actor, scope, parameterKey, at, isScope(preview) ? preview : undefined, historyCursor);
  let data = key.length <= 96 && configKey.test(key)
    ? await readDetails(key).catch(error => {
      if (error instanceof Problem && error.status === 404) return null;
      throw error;
    })
    : null;
  if (!data && items[0]) data = await readDetails(items[0].key);
  const current = data?.definition;
  const keyChoices = current && !items.some(item => item.key === current.key) ? [current, ...items] : items;
  const queryFields = { scope: scope.id, at, scopeAfter, keyAfter };
  const message = t(formErrors[stringField(search.error)]);
  const mayDraft = data && scope.write && (scope.root || data.definition.allow_override) &&
    data.definition.allowed_types.includes(scope.type_code);

  return (
    <main id="contenu" className="studio">
      <a href="/espace">{t('nav.my_space')}</a>
      <section className="studio-heading">
        <h1>{t('conf.title')}</h1>
        <p>{t('conf.lead')}</p>
      </section>

      {message && <p className="studio-notice" role="alert">{message}</p>}
      {!message && search.message === 'saved' && <p className="studio-notice" role="status">{t('common.saved_change')}</p>}

      <section className="studio-panel" aria-label={t('conf.filters')}>
        <form method="get" className="studio-form studio-filters">
          <input type="hidden" name="scopeAfter" value={scopeAfter} />
          <input type="hidden" name="keyAfter" value={keyAfter} />
          <label>{t('common.scope')}<select name="scope" defaultValue={scope.id}>
            {scopeChoices.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select></label>
          <label>{t('common.datetime_utc')}<input name="at" type="datetime-local" defaultValue={at.slice(0, 16)} required /></label>
          <label>{t('conf.setting')}<select name="key" defaultValue={current?.key ?? ''}>
            {!current && <option value="">{t('conf.no_setting')}</option>}
            {keyChoices.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select></label>
          <button type="submit" className="action">{t('common.view')}</button>
        </form>
        <div className="studio-links">
          {scopes.length > 50 && <a href={studioUrl({ at, scopeAfter: scopeOptions[49].id })}>{t('terr.next_scopes')}</a>}
          {scopeAfter && <a href={studioUrl({ at })}>{t('terr.first_scopes')}</a>}
          {definitions.length > 24 && <a href={studioUrl({ ...queryFields, keyAfter: items[23].key })}>{t('conf.next_settings')}</a>}
          {keyAfter && <a href={studioUrl({ ...queryFields, keyAfter: '' })}>{t('conf.first_settings')}</a>}
        </div>
      </section>

      {data ? (
        <>
          <section className="studio-panel" aria-labelledby="resolved-title">
            <h2 id="resolved-title">{data.definition.label}</h2>
            <p>{data.definition.description}</p>
            <dl className="studio-resolution">
              <div><dt>{t('conf.effective_value')}</dt><dd>{formatValue(data.result.value)}</dd></div>
              <div><dt>{t('conf.provenance')}</dt><dd>{data.result.source ? data.result.source.scope : data.result.value === null ? '—' : t('conf.default_value')}</dd></div>
              <div><dt>{t('common.version')}</dt><dd>{data.result.source?.version ?? '—'}</dd></div>
              <div><dt>{t('common.type')}</dt><dd>{t(kindLabels[data.definition.kind])}</dd></div>
            </dl>
            {data.result.source && <p>{t('conf.since_line', { at: moment(data.result.source.effectiveFrom), reason: data.result.source.reason })}</p>}
          </section>

          {data.preview && (() => {
            const { proposal, previous } = data.preview;
            const baseline = previous.source?.version ?? null;
            return (
              <section className="studio-panel" aria-labelledby="preview-title">
                <h2 id="preview-title">{t('conf.preview_version', { version: proposal.version })}</h2>
                <p>{scope.label} · {moment(proposal.effective_from)}</p>
                <dl className="studio-resolution">
                  <div><dt>{t('conf.reference_value')}</dt><dd>{formatValue(previous.value)}</dd></div>
                  <div><dt>{t('conf.proposed_value')}</dt><dd>{formatValue(proposal.value)}</dd></div>
                  <div><dt>{t('common.state')}</dt><dd>{t(stateLabels[proposal.state])}</dd></div>
                </dl>
                <p>{proposal.reason}</p>
                <div className="studio-links">
                  {proposal.state === 'draft' && scope.write &&
                    <VersionAction version={proposal} action="submit" label={t('conf.submit_review')} baseline={baseline} />}
                  {proposal.state === 'review' && scope.review && proposal.author_id !== actor &&
                    <VersionAction version={proposal} action="approve" label={t('conf.approve')} baseline={baseline} />}
                  {proposal.state === 'approved' && scope.publish &&
                    <VersionAction version={proposal} action="reopen" label={t('conf.reopen')} baseline={baseline} />}
                  {proposal.state === 'approved' && scope.publish && proposal.reviewed_against === baseline &&
                    <VersionAction version={proposal} action="publish" label={t('conf.confirm_publish')} baseline={baseline} />}
                </div>
              </section>
            );
          })()}

          {mayDraft && <DraftEditor def={data.definition} scopeId={scope.id} />}
          <section className="studio-panel" aria-labelledby="versions-title">
            <h2 id="versions-title">{t('conf.scope_versions')}</h2>
            {data.versions.length === 0 ? <p>{t('conf.no_local_version')}</p> : (
              <div className="studio-table" role="region" aria-label={t('conf.history')} tabIndex={0}>
                <table>
                  <thead><tr><th>{t('common.version')}</th><th>{t('common.value')}</th><th>{t('common.effective_from')}</th><th>{t('common.state')}</th><th>{t('common.action')}</th></tr></thead>
                  <tbody>
                    {data.versions.map(version => (
                      <tr key={version.id}>
                        <td>{version.version}</td><td>{formatValue(version.value)}</td>
                        <td>{moment(version.effective_from)}</td>
                        <td>{version.state === 'published' && version.effective_from.getTime() > Date.now()
                          ? t('conf.scheduled') : t(stateLabels[version.state])}</td>
                        <td>{version.state !== 'published'
                          ? <a href={studioUrl({ ...queryFields, key: current.key, preview: version.id, before: String(historyCursor ?? '') })}>{t('conf.preview')}</a>
                          : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="studio-links">
              {data.next && <a href={studioUrl({ ...queryFields, key: current.key, before: String(data.next) })}>{t('conf.previous_versions')}</a>}
              {historyCursor && <a href={studioUrl({ ...queryFields, key: current.key })}>{t('conf.recent_versions')}</a>}
            </div>
          </section>
        </>
      ) : (
        <section className="studio-panel"><h2>{t('conf.catalogue')}</h2><p>{t('conf.no_definition')}</p></section>
      )}
      {scope.root && scope.define && <DefinitionEditor scopeId={scope.id} types={await scopeTypes(settings)} />}
    </main>
  );
}
