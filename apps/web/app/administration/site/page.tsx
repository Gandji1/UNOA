import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { siteContexts, siteDetails } from '@/lib/site/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('nav.public') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/site';
const api = '/api/v1/site/';
const states: Record<string, [Key, 'ok' | 'warn' | 'muted']> = { draft: ['state.draft', 'warn'], published: ['state.online', 'ok'], archived: ['state.archived_f', 'muted'] };

export default async function SiteStudio({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const contexts = await siteContexts(settings, actor);
  const requested = field(search.scope);
  const selected = scopeIdFormat.test(requested) ? requested : contexts[0]?.id;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  if (!selected) {
    return <main id="contenu" className="studio"><section className="studio-heading"><h1>{t('nav.public')}</h1>
      <p>{t('site.no_scope')}</p></section></main>;
  }
  const data = await siteDetails(settings, actor, selected).catch(error => { if (error instanceof Problem) return null; throw error; });
  if (!data) return <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('nav.public')}</h1>{notice}<p>{t('common.scope_denied')}</p></section></main>;
  const { scope, rights, site, hosts, texts } = data;
  const back = `${path}?scope=${scope.id}`;
  const latest = texts.find(item => item.language === site?.default_language);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('nav.public')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">Site public · {scope.label}</p><h1>{latest?.name ?? t('nav.public')}</h1>
        <p>{t('site.lead')}</p></section>
      {notice}
      <section className="studio-panel" aria-label={t('terr.scope_choice')}>
        <form method="get" className="studio-form studio-filters">
          <label>{t('common.scope')}<select name="scope" defaultValue={scope.id}>
            {contexts.map(item => <option key={item.id} value={item.id}>{item.label}{item.site_id ? ' · site' : ''}</option>)}
          </select></label>
          <button className="action" type="submit">{t('common.view')}</button>
        </form>
      </section>
      {!site ? (
        <Panel title={t('site.create')} id="creer">
          <p>{t('site.none_yet')}</p>
          {rights.write && (
            <ActionForm action={`${api}sites`} back={back} hidden={{ scopeId: scope.id }} submit={t('site.create')}>
              <label>{t('site.default_language')}<input name="defaultLanguage" required maxLength={6} defaultValue="fr" /></label>
            </ActionForm>
          )}
        </Panel>
      ) : (
        <>
          <Panel title={t('site.publication')} id="statut">
            <p>{site.online ? <Badge tone="ok">{t('state.online')}</Badge> : <Badge tone="muted">{t('site.offline')}</Badge>} {t('site.default_language_line', { language: site.default_language })}</p>
            {rights.publish && (
              <ActionForm inline action={`${api}sites/${site.id}/online`} back={back} hidden={{ online: site.online ? 'false' : 'true' }}
                submit={site.online ? t('site.take_offline') : t('site.put_online')} />
            )}
            <p className="studio-help">{t('site.online_needs_texts')}</p>
            <p>{t('site.open_registration_label')} {site.open_registration ? <Badge tone="ok">{t('site.signup_open_lc')}</Badge> : <Badge tone="muted">{t('site.signup_closed_lc')}</Badge>}</p>
            {rights.publish && (
              <ActionForm inline action={`${api}sites/${site.id}/registration`} back={back} hidden={{ open: site.open_registration ? 'false' : 'true' }}
                submit={site.open_registration ? t('site.close_signup') : t('site.open_signup')} />
            )}
            <p className="studio-help">{t('site.signup_help')}</p>
          </Panel>
          <Panel title={t('site.hostnames')} id="hotes">
            {hosts.length === 0 ? <p>{t('site.no_hostname')}</p> : (
              <ul>{hosts.map(item => (
                <li key={item.host}><code>{item.host}</code>
                  {rights.write && <ActionForm inline action={`${api}sites/${site.id}/hosts`} back={back} hidden={{ host: item.host, remove: 'true' }} submit={t('common.remove')} />}</li>
              ))}</ul>
            )}
            {rights.write && (
              <ActionForm action={`${api}sites/${site.id}/hosts`} back={back} submit={t('common.add')}>
                <label>{t('site.hostname_field')}<input name="host" required maxLength={260} placeholder="campus.exemple.org" /></label>
              </ActionForm>
            )}
          </Panel>
          <Panel title={t('site.texts')} id="textes">
            {texts.length === 0 ? <p>{t('site.no_text')}</p> : (
              <Table label={t('site.text_versions')} head={[t('common.language'), t('common.name'), t('common.state'), t('state.created_f'), t('state.published_f'), t('common.action')]}>
                {texts.map(item => (
                  <tr key={item.id}>
                    <td>{item.language}</td><td>{item.name}</td>
                    <td><Badge tone={states[item.state][1]}>{t(states[item.state][0])}</Badge></td>
                    <td>{moment(item.created_at)}</td><td>{item.published_at ? moment(item.published_at) : '—'}</td>
                    <td>{item.state === 'draft' && rights.publish && item.author_id !== actor
                      ? <ActionForm inline action={`${api}sites/${site.id}/publish`} back={back} hidden={{ textId: item.id }} submit={t('common.publish')} />
                      : item.state === 'draft' ? <span className="muted">{t('site.to_publish_by_other')}</span> : '—'}</td>
                  </tr>
                ))}
              </Table>
            )}
            {rights.write && (
              <Editor summary={t('site.write_version')}>
                <ActionForm action={`${api}sites/${site.id}/texts`} back={back} submit={t('act.save_draft')}
                  confirm={t('site.markup_help')}>
                  <label>{t('common.language')}<input name="language" required maxLength={6} defaultValue={latest?.language ?? site.default_language} /></label>
                  <label>{t('common.name')}<input name="name" required maxLength={160} defaultValue={latest?.name} /></label>
                  <label>{t('site.short_name')}<input name="shortName" required maxLength={24} defaultValue={latest?.short_name} /></label>
                  <label>{t('site.tagline')}<input name="tagline" maxLength={200} defaultValue={latest?.tagline ?? ''} /></label>
                  <label>{t('site.home_title')}<input name="heroTitle" maxLength={160} defaultValue={latest?.hero_title ?? ''} /></label>
                  <label>{t('site.illustration')}<input type="url" name="heroImageUrl" maxLength={2000} defaultValue={latest?.hero_image_url ?? ''} /></label>
                  <label>{t('site.logo')}<input type="url" name="logoUrl" maxLength={2000} defaultValue={latest?.logo_url ?? ''} />
                    <span className="studio-help">{t('site.logo_help')}</span></label>
                  <label className="studio-wide">{t('site.home_text')}<textarea name="heroText" maxLength={1000} defaultValue={latest?.hero_text ?? ''} /></label>
                  <label className="studio-wide">{t('site.about')}<textarea name="about" maxLength={20000} rows={6} defaultValue={latest?.about ?? ''} /></label>
                  <label className="studio-wide">{t('common.contacts')}<textarea name="contact" maxLength={2000} defaultValue={latest?.contact ?? ''} /></label>
                  <label className="studio-wide">{t('shell.legal')}<textarea name="legalNotice" maxLength={40000} rows={6} defaultValue={latest?.legal_notice ?? ''} /></label>
                  <label className="studio-wide">{t('site.privacy')}<textarea name="privacyNotice" maxLength={40000} rows={6} defaultValue={latest?.privacy_notice ?? ''} /></label>
                  <label className="studio-wide">{t('site.footer')}<input name="footer" maxLength={500} defaultValue={latest?.footer ?? ''} /></label>
                </ActionForm>
              </Editor>
            )}
          </Panel>
        </>
      )}
    </main>
  );
}
