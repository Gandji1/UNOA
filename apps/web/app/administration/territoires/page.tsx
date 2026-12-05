import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { readableTerritories, scopeTypeCatalogue, territoryDetails } from '@/lib/territory/store';
import { Problem } from '@/lib/shared/validation';
import { AttachmentClosure, AttachmentEditor, ChildEditor, isEstablishment, kindLabels, LabelEditor, natureLabels, TerritoryEditor, TypeEditor } from './components';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('terr.title') };
}
export const dynamic = 'force-dynamic';

const path = '/administration/territoires';
const formErrors: Record<string, Key> = {
  '400': 'territory.check_fields',
  '403': 'common.action_denied',
  '404': 'territory.not_found',
  '409': 'territory.conflict',
  '413': 'error.413',
  '422': 'territory.refused',
  '503': 'territory.unavailable',
};

type Search = Record<string, string | string[] | undefined>;
const stringField = (value: Search[string]) => typeof value === 'string' ? value : '';
const isScope = (value: string) => scopeIdFormat.test(value);
const studioUrl = (fields: Record<string, string>) => path + '?' + new URLSearchParams(fields).toString();

export default async function Territoires({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const token = (await cookies()).get(cookieName(settings, 'session'))?.value;
  const actor = await sessionAccount(settings, token).catch(() => null);
  if (!actor) redirect('/connexion');

  const search = await searchParams;
  const scopeAfter = stringField(search.scopeAfter);
  const childAfter = stringField(search.childAfter);
  const scopes = await readableTerritories(settings, actor, isScope(scopeAfter) ? scopeAfter : undefined);
  const options = scopes.slice(0, 50);
  const selected = stringField(search.scope);
  const selectedId = isScope(selected) ? selected : options[0]?.id;
  const message = t(formErrors[stringField(search.error)]);

  if (!selectedId) {
    return (
      <main id="contenu">
        <a href="/espace">{t('nav.my_space')}</a>
        <section className="account-panel">
          <h1>{t('terr.title')}</h1>
          <p>{scopeAfter ? t('terr.no_more_scope') : t('terr.no_scope_granted')}</p>
          {scopeAfter && <p><a href={path}>{t('terr.back_to_first')}</a></p>}
        </section>
      </main>
    );
  }

  const data = await territoryDetails(settings, actor, selectedId, isScope(childAfter) ? childAfter : undefined)
    .catch(error => {
      if (error instanceof Problem && [403, 404].includes(error.status)) return null;
      throw error;
    });
  if (!data) {
    return (
      <main id="contenu">
        <section className="account-panel">
          <h1>{t('terr.title')}</h1>
          <p>{t('common.scope_unreachable')}</p>
          <p><a href={path}>{t('terr.pick_allowed_scope')}</a></p>
        </section>
      </main>
    );
  }

  const { scope, children, labels, attachments, hosted } = data;
  const choices = options.some(option => option.id === scope.id) ? options : [scope, ...options];
  const types = await scopeTypeCatalogue(settings);
  const targets = options.filter(option =>
    option.id !== scope.id && (option.nature === 'territory' || option.nature === 'jurisdiction'));

  return (
    <main id="contenu" className="studio">
      <a href="/espace">{t('nav.my_space')}</a>
      <section className="studio-heading">
        <h1>{t('terr.title')}</h1>
        <p>{t('terr.lead')}</p>
      </section>

      {message && <p className="studio-notice" role="alert">{message}</p>}
      {!message && search.message === 'saved' && <p className="studio-notice" role="status">{t('common.saved_change')}</p>}

      <section className="studio-panel" aria-label={t('terr.scope_choice')}>
        <form method="get" className="studio-form studio-filters">
          <label>{t('common.scope')}<select name="scope" defaultValue={scope.id}>
            {choices.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select></label>
          <button type="submit" className="action">{t('common.view')}</button>
        </form>
        <div className="studio-links">
          {scopes.length > 50 && <a href={studioUrl({ scopeAfter: options[49].id })}>{t('terr.next_scopes')}</a>}
          {scopeAfter && <a href={path}>{t('terr.first_scopes')}</a>}
        </div>
      </section>

      <section className="studio-panel" aria-labelledby="identite-title">
        <h2 id="identite-title">{scope.label}</h2>
        <dl className="studio-resolution">
          <div><dt>{t('common.type')}</dt><dd>{scope.type_label}</dd></div>
          <div><dt>{t('common.nature')}</dt><dd>{t(natureLabels[scope.nature])}</dd></div>
          <div><dt>{t('terr.parent_scope')}</dt><dd>{scope.parent_label ?? t('terr.platform_root')}</dd></div>
          <div><dt>{t('common.time_zone_short')}</dt><dd>{scope.time_zone ?? t('common.not_recorded_m')}</dd></div>
          <div><dt>{t('common.currency')}</dt><dd>{scope.currency ?? t('common.not_recorded_f')}</dd></div>
          <div><dt>{t('terr.regional_format')}</dt><dd>{scope.locale ?? t('common.not_recorded_m')}</dd></div>
          <div><dt>{t('attendance.one')}</dt><dd>{moment(scope.present_from)} → {moment(scope.present_until)}</dd></div>
        </dl>
        {isEstablishment(scope) && (
          <dl className="studio-resolution">
            <div><dt>{t('terr.legal_identity')}</dt><dd>{scope.legal_name ?? t('common.not_published_f')}</dd></div>
            <div><dt>{t('common.contacts')}</dt><dd>{scope.contact ?? t('common.not_published_mp')}</dd></div>
          </dl>
        )}
      </section>

      <section className="studio-panel" aria-labelledby="designations-title">
        <h2 id="designations-title">{t('terr.translated_labels')}</h2>
        {labels.length === 0 ? <p>{t('terr.no_translation')}</p> : (
          <div className="studio-table" role="region" aria-label={t('terr.translated_labels')} tabIndex={0}>
            <table>
              <thead><tr><th>{t('common.language')}</th><th>{t('terr.designation')}</th><th>{t('common.updated_at')}</th></tr></thead>
              <tbody>{labels.map(item => (
                <tr key={item.language}>
                  <td>{item.language}</td><td>{item.label}</td><td>{moment(item.updated_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {scope.write && <LabelEditor scope={scope} />}
      </section>

      <section className="studio-panel" aria-labelledby="sous-portees-title">
        <h2 id="sous-portees-title">{t('terr.children')}</h2>
        {children.length === 0 ? <p>{t('terr.no_child')}</p> : (
          <div className="studio-table" role="region" aria-label={t('terr.children')} tabIndex={0}>
            <table>
              <thead><tr><th>{t('common.scope')}</th><th>{t('common.nature')}</th><th>{t('common.time_zone_short')}</th><th>{t('common.currency')}</th><th>{t('attendance.one')}</th></tr></thead>
              <tbody>{children.map(child => (
                <tr key={child.id}>
                  <td><a href={studioUrl({ scope: child.id })}>{child.label}</a></td>
                  <td>{t(natureLabels[child.nature])}</td>
                  <td>{child.time_zone ?? '—'}</td>
                  <td>{child.currency ?? '—'}</td>
                  <td>{moment(child.present_from)} → {moment(child.present_until)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        <div className="studio-links">
          {data.nextChild && <a href={studioUrl({ scope: scope.id, childAfter: data.nextChild })}>{t('terr.next_children')}</a>}
          {childAfter && <a href={studioUrl({ scope: scope.id })}>{t('terr.first_children')}</a>}
        </div>
      </section>

      <section className="studio-panel" aria-labelledby="rattachements-title">
        <h2 id="rattachements-title">{t('terr.attachments')}</h2>
        {isEstablishment(scope) ? (
          attachments.length === 0 ? <p>{t('terr.no_attachment')}</p> : (
            <div className="studio-table" role="region" aria-label={t('terr.institution_attachments')} tabIndex={0}>
              <table>
                <thead><tr><th>{t('terr.target_scope')}</th><th>{t('common.nature')}</th><th>{t('common.period')}</th><th>{t('common.justification')}</th><th>{t('common.action')}</th></tr></thead>
                <tbody>{attachments.map(item => (
                  <tr key={item.id}>
                    <td>{item.territory_label}</td><td>{t(kindLabels[item.kind])}</td>
                    <td>{moment(item.effective_from)} → {moment(item.effective_until)}</td>
                    <td>{item.reason}</td>
                    <td>{item.effective_until === null && scope.write
                      ? <AttachmentClosure scope={scope} attachment={item} /> : '—'}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        ) : (
          hosted.length === 0 ? <p>{t('terr.no_attached_institution')}</p> : (
            <div className="studio-table" role="region" aria-label={t('terr.attached_institutions')} tabIndex={0}>
              <table>
                <thead><tr><th>{t('scope.level.institution')}</th><th>{t('common.nature')}</th><th>{t('common.period')}</th><th>{t('common.justification')}</th></tr></thead>
                <tbody>{hosted.map(item => (
                  <tr key={item.id}>
                    <td>{item.territory_label}</td><td>{t(kindLabels[item.kind])}</td>
                    <td>{moment(item.effective_from)} → {moment(item.effective_until)}</td>
                    <td>{item.reason}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        )}
        {scope.write && isEstablishment(scope) && targets.length > 0 && <AttachmentEditor scope={scope} targets={targets} />}
      </section>

      {scope.creates && <ChildEditor scope={scope} types={types} />}
      {scope.write && <TerritoryEditor scope={scope} />}
      {scope.root && scope.define && (stringField(search.avance) === '1' ? <TypeEditor scope={scope} types={types} />
        : <p className="muted"><a href={`${path}?scope=${scope.id}&avance=1`}>{t('terr.scope_types')}</a></p>)}
    </main>
  );
}
