import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { formatOffset } from '@unoa/domain/learning';
import { cookieName, iamSettings, scopeIdFormat } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { Problem } from '@/lib/shared/validation';
import { courseDetails, courseVersionDetails, lmsContexts, lmsOverview, type LessonRow, type ModuleRow } from '@/lib/lms/studio';
import { Markup } from '@/lib/lms/markup';
import { LessonEditor, type LibraryItem } from '@/lib/lms/editor';
import { acceptedExtensions, assetKinds } from '@/lib/lms/assets';
import { ActionForm, Badge, Editor, Hidden, Panel, Table } from '../forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export const metadata: Metadata = { title: 'Cours en ligne' };
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/cours';
const api = '/api/v1/lms/';
const kindLabels: Record<string, Key> = {
  page: 'lesson.page', video: 'lesson.video', audio: 'lesson.audio', document: 'common.document', link: 'common.link', activity: 'common.activity',
};
const states: Record<string, [Key, 'ok' | 'warn' | 'muted' | 'info']> = {
  draft: ['state.draft', 'warn'], review: ['state.review', 'info'], published: ['state.published_f', 'ok'], retired: ['state.superseded_f', 'muted'],
};
const State = async ({ state }: { state: string }) => {
  const { t } = await speak();
  return <Badge tone={states[state][1]}>{t(states[state][0])}</Badge>;
};
const megabytes = (bytes: number) => bytes >= 1024 * 1024 * 1024 ? (bytes / 1024 / 1024 / 1024).toFixed(1) + ' Go'
  : bytes >= 1024 * 1024 ? Math.round(bytes / 1024 / 1024) + ' Mo'
  : bytes > 0 ? Math.max(1, Math.round(bytes / 1024)) + ' Ko' : 'rien';

// An imported document is shown in place: the browser reads a PDF, the text of
// a Word file is displayed, every file stays downloadable.
function LessonMedia({ lesson }: { lesson: LessonRow }) {
  const href = '/api/v1/lms/files/' + lesson.asset_id;
  if (lesson.asset_kind === 'image') return <figure className="markup-figure">{/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={href} alt={lesson.title} loading="lazy" /></figure>;
  if (lesson.asset_format === 'pdf') return <object className="document-frame" data={href} type="application/pdf" aria-label={lesson.title}>
    <p><a href={href}>Ouvrir le document {lesson.asset_title}</a></p></object>;
  return <p><a className="secondary" href={href} rel="noopener noreferrer">Ouvrir : {lesson.asset_title}</a></p>;
}

// The fields of a lesson, shared by creation and modification.
async function LessonFields({ lesson, modules, lessons, library, versionId, draft }: {
  lesson?: LessonRow; modules: ModuleRow[]; lessons: LessonRow[]; library: LibraryItem[]; versionId: string;
  draft?: { body: string | null; saved_at: string } | null;
}) {
  const { t } = await speak();
  const media = library.filter(item => item.kind !== 'captions');
  const captions = library.filter(item => item.kind === 'captions');
  return (
    <>
      {!lesson && <label>Module<select name="moduleId">{modules.map(module => <option key={module.id} value={module.id}>{module.ordinal}. {module.title}</option>)}</select></label>}
      <label>{t('common.nature')}<select name="kind" defaultValue={lesson?.kind ?? 'page'}>{Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
      <label className="studio-wide">{t('common.title')}<input name="title" required maxLength={200} defaultValue={lesson?.title ?? ''} /></label>
      <LessonEditor versionId={versionId} lessonId={lesson?.id} label="Contenu ou consigne" defaultValue={lesson?.body ?? ''} library={library} draft={lesson ? null : draft} />
      <label>Fichier de la médiathèque<select name="assetId" defaultValue={lesson?.asset_id ?? ''}>
        <option value="">— aucun —</option>{media.map(item => <option key={item.id} value={item.id}>{item.title} ({item.format})</option>)}</select></label>
      <label>…ou adresse HTTPS<input name="mediaUrl" type="url" maxLength={2000} defaultValue={lesson?.media_url ?? ''} /></label>
      <label>Sous-titres importés<select name="captionsAssetId" defaultValue={lesson?.captions_asset_id ?? ''}>
        <option value="">— aucun —</option>{captions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <label>…ou sous-titres WebVTT (HTTPS)<input name="captionsUrl" type="url" maxLength={2000} defaultValue={lesson?.captions_url ?? ''} /></label>
      <label>Langue des sous-titres<input name="captionsLanguage" maxLength={6} defaultValue={lesson?.captions_language ?? ''} /></label>
      <label className="studio-wide">Chapitres (une ligne « mm:ss Titre »)<textarea name="chapters" maxLength={8000}
        defaultValue={(lesson?.chapters ?? []).map(item => formatOffset(item.at) + ' ' + item.title).join('\n')} /></label>
      <label className="studio-wide">Transcription<textarea name="transcript" maxLength={60000} defaultValue={lesson?.transcript ?? ''} /></label>
      <label>{t('common.duration_minutes')}<input type="number" name="expectedMinutes" min={1} defaultValue={lesson?.expected_minutes ?? ''} /></label>
      <label>Exige la leçon<select name="requiresLessonId" defaultValue={lesson?.requires_lesson_id ?? ''}><option value="">— aucune —</option>
        {lessons.filter(item => item.id !== lesson?.id).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <label className="studio-wide">Droits et licence<input name="rights" required maxLength={500} defaultValue={lesson?.rights ?? ''} placeholder="Auteur, licence, autorisation de diffusion" /></label>
      <label className="studio-checkbox"><input type="checkbox" name="downloadable" defaultChecked={lesson?.downloadable} /> Téléchargement permis</label>
    </>
  );
}

function refused(error: unknown) {
  if (error instanceof Problem) return null;
  throw error;
}

export default async function Studio({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const denied = <main id="contenu" className="studio"><section className="studio-panel"><h1>Cours en ligne</h1>{notice}
    <p>{t('common.item_denied')}</p><p><a href={path}>Revenir au studio</a></p></section></main>;

  const versionId = field(search.version);
  if (scopeIdFormat.test(versionId)) {
    const data = await courseVersionDetails(settings, actor, versionId).catch(refused);
    if (!data) return denied;
    const { version, course, rights, modules, lessons, library, draft } = data;
    const back = `${path}?version=${version.id}`;
    const editable = version.state === 'draft' && rights.write;
    const action = (part: string) => `${api}course-versions/${version.id}/${part}`;
    return (
      <main id="contenu" className="studio">
        <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <a href={path}>Cours en ligne</a> ›{' '}
          <a href={`${path}?course=${course.id}`}>{course.code}</a> › <span aria-current="page">v{version.number} ({version.language})</span></nav>
        <section className="studio-heading">
          <p className="eyebrow">{course.code} · version {version.number} · {version.language}</p>
          <h1>{version.title}</h1>
          <p><State state={version.state} />{version.variant_of && <Badge tone="info">Variante : {version.variant_note}</Badge>}</p>
        </section>
        {notice}
        <Panel title="Syllabus" id="syllabus">
          <h3>Objectifs</h3><p>{version.objectives}</p>
          {version.prerequisites && <><h3>Prérequis</h3><p>{version.prerequisites}</p></>}
          {version.methods && <><h3>Méthodes</h3><p>{version.methods}</p></>}
          {version.bibliography && <><h3>Bibliographie</h3><p>{version.bibliography}</p></>}
          {version.expected_hours && <p className="muted">Temps prévu : {Number(version.expected_hours)} h</p>}
          {editable && (
            <Editor summary="Modifier le syllabus">
              <ActionForm action={action('update')} back={back} submit={t('common.save')}>
                <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} defaultValue={version.title} /></label>
                <label className="studio-wide">Objectifs<textarea name="objectives" required maxLength={4000} defaultValue={version.objectives} /></label>
                <label className="studio-wide">Prérequis<textarea name="prerequisites" maxLength={2000} defaultValue={version.prerequisites ?? ''} /></label>
                <label className="studio-wide">Méthodes<textarea name="methods" maxLength={2000} defaultValue={version.methods ?? ''} /></label>
                <label className="studio-wide">Bibliographie<textarea name="bibliography" maxLength={4000} defaultValue={version.bibliography ?? ''} /></label>
                <label>Heures prévues<input type="number" name="expectedHours" min={0.5} step="0.5" defaultValue={version.expected_hours ?? ''} /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>

        <Panel title="Modules et leçons" id="modules">
          {modules.length === 0 && <p>Aucun module. Commencez par en créer un : il regroupe les leçons d’une même étape.</p>}
          {modules.map((module, moduleIndex) => (
            <section key={module.id} className="period">
              <div className="panel-head"><h3>{module.ordinal}. {module.title}</h3>
                <Badge tone={module.access_mode === 'sequential' ? 'info' : 'muted'}>{module.access_mode === 'sequential' ? 'accès séquentiel' : 'accès libre'}</Badge>
                {editable && <span className="studio-actions">
                  {moduleIndex > 0 && <ActionForm inline action={action('move')} back={back} hidden={{ kind: 'module', itemId: module.id, direction: 'up' }} submit="↑" />}
                  {moduleIndex < modules.length - 1 && <ActionForm inline action={action('move')} back={back} hidden={{ kind: 'module', itemId: module.id, direction: 'down' }} submit="↓" />}
                  {!lessons.some(lesson => lesson.module_id === module.id) &&
                    <ActionForm inline action={action('remove')} back={back} hidden={{ kind: 'module', itemId: module.id }} submit={t('common.remove')} />}
                </span>}
              </div>
              {module.summary && <p className="muted">{module.summary}</p>}
              {editable && (
                <Editor summary="Modifier ce module">
                  <ActionForm action={action('update-module')} back={back} hidden={{ moduleId: module.id }} submit={t('common.save')}>
                    <label className="studio-wide">{t('common.title')}<input name="title" required maxLength={200} defaultValue={module.title} /></label>
                    <label>Accès<select name="accessMode" defaultValue={module.access_mode}><option value="free">Libre</option><option value="sequential">Séquentiel</option></select></label>
                    <label className="studio-wide">{t('common.summary')}<textarea name="summary" maxLength={2000} defaultValue={module.summary ?? ''} /></label>
                  </ActionForm>
                </Editor>
              )}
              <ol className="lesson-list">
                {lessons.filter(lesson => lesson.module_id === module.id).map((lesson, lessonIndex, siblings) => (
                  <li key={lesson.id}>
                    <details>
                      <summary>{lesson.title} <Badge tone="muted">{t(kindLabels[lesson.kind])}</Badge>
                        {lesson.asset_id && <Badge tone="info">fichier : {lesson.asset_title}</Badge>}
                        {lesson.requires_lesson_id && <Badge tone="warn">conditionnelle</Badge>}
                        {(lesson.captions_url || lesson.captions_asset_id) && <Badge tone="info">sous-titres</Badge>}</summary>
                      {lesson.body && <Markup source={lesson.body} />}
                      {lesson.asset_id && <LessonMedia lesson={lesson} />}
                      {lesson.media_url && <p><a href={lesson.media_url} rel="noopener noreferrer">{lesson.media_url}</a></p>}
                      {lesson.chapters.length > 0 && <ul>{lesson.chapters.map(item => <li key={item.at}>{formatOffset(item.at)} {item.title}</li>)}</ul>}
                      <p className="muted">Droits : {lesson.rights}{lesson.downloadable ? ' · téléchargement permis' : ''}</p>
                      {editable && (
                        <>
                          <div className="studio-actions">
                            {lessonIndex > 0 && <ActionForm inline action={action('move')} back={back} hidden={{ kind: 'lesson', itemId: lesson.id, direction: 'up' }} submit="↑ Monter" />}
                            {lessonIndex < siblings.length - 1 && <ActionForm inline action={action('move')} back={back} hidden={{ kind: 'lesson', itemId: lesson.id, direction: 'down' }} submit="↓ Descendre" />}
                            <ActionForm inline action={action('remove')} back={back} hidden={{ kind: 'lesson', itemId: lesson.id }} submit="Retirer la leçon" confirm="La leçon sera supprimée de ce brouillon." />
                          </div>
                          <Editor summary="Modifier cette leçon">
                            <ActionForm action={action('update-lesson')} back={back} hidden={{ lessonId: lesson.id, moduleId: module.id }} submit="Enregistrer la leçon">
                              <LessonFields lesson={lesson} modules={modules} lessons={lessons} library={library.assets} versionId={version.id} />
                            </ActionForm>
                          </Editor>
                        </>
                      )}
                    </details>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {editable && (
            <div className="editor-grid">
              <Editor summary="Ajouter un module">
                <ActionForm action={action('modules')} back={back} submit={t('common.add')}>
                  <label>{t('common.rank')}<input type="number" name="ordinal" required min={1} defaultValue={modules.length + 1} /></label>
                  <label>Accès<select name="accessMode"><option value="free">Libre</option><option value="sequential">Séquentiel</option></select></label>
                  <label className="studio-wide">{t('common.title')}<input name="title" required maxLength={200} /></label>
                  <label className="studio-wide">{t('common.summary')}<textarea name="summary" maxLength={2000} /></label>
                </ActionForm>
              </Editor>
              {modules.length > 0 && (
                <Editor summary="Ajouter une leçon, une ressource ou une activité">
                  <ActionForm action={action('lessons')} back={back} submit="Ajouter la leçon">
                    <LessonFields modules={modules} lessons={lessons} library={library.assets} versionId={version.id} draft={draft} />
                  </ActionForm>
                </Editor>
              )}
            </div>
          )}
        </Panel>

        {rights.write && (
          <Panel title="Médiathèque de la composante" id="mediatheque">
            <p className="studio-help">Importez ici vos documents, images, sons et vidéos : ils restent dans la plateforme, sont servis aux seuls inscrits et s’insèrent dans les leçons.
              Un document Word ou une présentation sont aussi convertis en texte lisible ; un PDF s’affiche tel quel. Espace occupé : {megabytes(library.used)} sur {megabytes(library.quota)}.</p>
            {editable && (
              <form method="post" action={api + 'files'} encType="multipart/form-data" className="studio-form">
                <Hidden values={{ return: back, scopeId: course.owner_scope_id }} />
                <label className="studio-wide">{t('common.file')}<input type="file" name="file" required accept={acceptedExtensions} /></label>
                <label>Titre affiché<input name="title" maxLength={200} /></label>
                <label className="studio-wide">Description de l’image (obligatoire pour une image)<input name="altText" maxLength={400} /></label>
                <label className="studio-wide">Droits et licence<input name="rights" required maxLength={500} placeholder="Auteur, licence, autorisation de diffusion" /></label>
                <div className="studio-actions"><button className="action" type="submit">Importer dans la médiathèque</button></div>
              </form>
            )}
            {library.assets.length === 0 ? <p>Aucun fichier importé.</p> : (
              <ul className="asset-grid">
                {library.assets.map(item => (
                  <li key={item.id}>
                    {item.kind === 'image'
                      /* eslint-disable-next-line @next/next/no-img-element */
                      ? <img src={`${api}files/${item.id}`} alt={item.alt_text ?? item.title} loading="lazy" />
                      : <p className="eyebrow">{assetKinds[item.kind]} · {item.format.toUpperCase()}</p>}
                    <strong>{item.title}</strong>
                    <p className="muted">{megabytes(item.size_bytes)} · {item.uses} usage(s)
                      {item.extraction === 'text' && ' · texte extrait'}{item.extraction === 'embedded' && ' · lu dans la page'}
                      {item.extraction === 'failed' && ' · texte non extrait'}</p>
                    <p><a href={`${api}files/${item.id}`} rel="noopener noreferrer">{t('common.open')}</a></p>
                    <code>fichier:{item.id}</code>
                    {editable && item.uses === 0 && <ActionForm inline action={api + 'files/archive-file'} back={back} hidden={{ assetId: item.id }} submit={t('act.archive')} confirm="Le fichier ne sera plus proposé." />}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        <Panel title="Validation et diffusion" id="validation">
          {version.review_note && <p className="studio-notice">Observation : {version.review_note}</p>}
          <div className="studio-actions">
            {editable && <ActionForm inline action={action('submit')} back={back} submit="Soumettre à la validation" />}
            <a className="secondary" href={`${api}course-versions/${version.id}/export`} download>Exporter (JSON)</a>
          </div>
          {version.state === 'review' && rights.review && version.author_id !== actor && (
            <div className="editor-grid">
              <ActionForm action={action('review')} back={back} hidden={{ decision: 'approve' }} submit="Valider et publier">
                <label className="studio-checkbox"><input type="checkbox" name="discipline" required /> Contrôle disciplinaire effectué</label>
                <label className="studio-checkbox"><input type="checkbox" name="pedagogy" required /> Contrôle pédagogique et accessibilité effectué</label>
                <label className="studio-checkbox"><input type="checkbox" name="rights" required /> Droits d’auteur et de diffusion vérifiés</label>
                <label className="studio-wide">{t('common.observation')}<input name="note" maxLength={1000} /></label>
              </ActionForm>
              <ActionForm action={action('review')} back={back} hidden={{ decision: 'reject' }} submit="Renvoyer à l’auteur">
                <label className="studio-wide">{t('common.reason')}<textarea name="note" required maxLength={1000} /></label>
              </ActionForm>
            </div>
          )}
          {(version.state === 'published' || version.state === 'retired') && rights.write && (
            <Editor summary="Préparer une nouvelle édition ou une variante linguistique">
              <ActionForm action={action('derive')} back={`${path}?course=${course.id}`} submit="Créer le brouillon">
                <label>Langue (vide = même langue)<input name="language" maxLength={6} /></label>
                <label>Note de variante<input name="variantNote" maxLength={500} /></label>
              </ActionForm>
            </Editor>
          )}
          {version.state === 'published' && rights.manage && (
            <Editor summary="Ouvrir une offre pour une promotion">
              <ActionForm action={action('offerings')} back={`${path}?course=${course.id}`} submit="Créer l’offre">
                <label className="studio-wide">Promotion ou groupe<input name="label" required maxLength={200} /></label>
                <label>Fuseau horaire IANA<input name="timeZone" required maxLength={64} placeholder="Africa/Porto-Novo" /></label>
                <label>{t('common.start')}<input type="date" name="startsOn" required /></label>
                <label>{t('common.end')}<input type="date" name="endsOn" required /></label>
              </ActionForm>
            </Editor>
          )}
        </Panel>
      </main>
    );
  }

  const courseId = field(search.course);
  if (scopeIdFormat.test(courseId)) {
    const data = await courseDetails(settings, actor, courseId).catch(refused);
    if (!data) return denied;
    const { course, rights, versions, offerings } = data;
    const back = `${path}?course=${course.id}`;
    return (
      <main id="contenu" className="studio">
        <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <a href={`${path}?scope=${course.owner_scope_id}`}>Cours en ligne</a> ›{' '}
          <span aria-current="page">{course.code}</span></nav>
        <section className="studio-heading"><p className="eyebrow">{course.owner_label}</p><h1>{course.title}</h1>
          <p>Le cours du catalogue est distinct de ses versions pédagogiques et de ses offres par promotion.</p></section>
        {notice}
        <Panel title="Versions pédagogiques" id="versions">
          {versions.length === 0 ? <p>{t('empty.no_version')}</p> : (
            <Table label={t('common.versions')} head={[t('common.version'), t('common.language'), t('common.name_of'), t('common.state'), t('common.publication')]}>
              {versions.map(version => (
                <tr key={version.id}><td><a href={`${path}?version=${version.id}`}>v{version.number}</a></td><td>{version.language}</td>
                  <td>{version.title}{version.variant_of && ' (variante)'}</td><td><State state={version.state} /></td>
                  <td>{version.published_at ? moment(version.published_at) : '—'}</td></tr>
              ))}
            </Table>
          )}
          {rights.write && (
            <>
              <Editor summary="Rédiger une nouvelle version">
                <ActionForm action={`${api}courses/${course.id}/versions`} back={back} submit="Créer le brouillon">
                  <label>{t('common.language')}<input name="language" required maxLength={6} defaultValue="fr" /></label>
                  <label>{t('common.name_of')}<input name="title" required maxLength={200} defaultValue={course.title} /></label>
                  <label className="studio-wide">Objectifs<textarea name="objectives" required maxLength={4000} /></label>
                  <label className="studio-wide">Prérequis<textarea name="prerequisites" maxLength={2000} /></label>
                  <label className="studio-wide">Méthodes<textarea name="methods" maxLength={2000} /></label>
                  <label className="studio-wide">Bibliographie<textarea name="bibliography" maxLength={4000} /></label>
                </ActionForm>
              </Editor>
              <p className="studio-help">Pour restaurer un export, envoyez son contenu JSON à <code>POST {api}courses/{course.id}/import</code>.</p>
            </>
          )}
        </Panel>
        <Panel title="Offres par promotion" id="offres">
          {offerings.length === 0 ? <p>{t('empty.no_offer')}</p> : (
            <Table label="Offres" head={['Promotion', t('common.version'), t('common.period'), t('common.time_zone_short'), t('common.members'), t('common.state')]}>
              {offerings.map(item => (
                <tr key={item.id}><td><a href={`/apprendre/${item.id}`}>{item.label}</a></td><td>v{item.number}</td>
                  <td>{item.starts_on} → {item.ends_on}</td><td>{item.time_zone}</td><td>{item.members}</td>
                  <td>{item.state === 'open' ? <Badge tone="ok">ouverte</Badge> : <Badge tone="muted">{t('state.closed_lc')}</Badge>}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
      </main>
    );
  }

  const contexts = await lmsContexts(settings, actor);
  const requested = field(search.scope);
  const selected = scopeIdFormat.test(requested) ? requested : contexts[0]?.id;
  if (!selected) {
    return <main id="contenu" className="studio"><section className="studio-heading"><h1>Cours en ligne</h1>
      <p>Aucune structure ne vous est attribuée pour la conception de cours.</p></section></main>;
  }
  const data = await lmsOverview(settings, actor, selected).catch(refused);
  if (!data) return denied;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">Cours en ligne</span></nav>
      <section className="studio-heading"><p className="eyebrow">Studio pédagogique</p><h1>{data.scope.label}</h1>
        <p>Rédigez le syllabus, les modules, les leçons et les activités des cours du catalogue, faites-les valider puis offrez-les aux promotions.</p></section>
      {notice}
      <section className="studio-panel" aria-label="Choix de la structure">
        <form method="get" className="studio-form studio-filters">
          <label>{t('common.structure')}<select name="scope" defaultValue={selected}>{contexts.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <button className="action" type="submit">{t('common.view')}</button>
        </form>
      </section>
      {data.requests.length > 0 && (
        <Panel title="Cours proposés par les enseignants" id="propositions">
          {data.requests.map(request => (
            <section key={request.id} className="studio-panel">
              <h3>{request.code} — {request.title}</h3>
              <p className="muted">Proposé par {request.author} le {moment(request.created_at)}
                {request.expected_hours ? ` · ${Number(request.expected_hours)} h` : ''} · langue {request.language}</p>
              <p>{request.summary}</p>
              <h4>Objectifs</h4><p>{request.objectives}</p>
              {request.audience && <p className="muted">Public : {request.audience}</p>}
              {data.rights.catalog && !request.own && (
                <div className="editor-grid">
                  <ActionForm action={`${api}course-requests/decide-request`} back={`${path}?scope=${data.scope.id}`} hidden={{ requestId: request.id, decision: 'accept' }}
                    submit="Accepter et créer le cours" confirm="Le cours sera créé au catalogue et son brouillon confié à l’enseignant.">
                    <label className="studio-wide">{t('common.observation')}<input name="note" maxLength={2000} /></label>
                  </ActionForm>
                  <ActionForm action={`${api}course-requests/decide-request`} back={`${path}?scope=${data.scope.id}`} hidden={{ requestId: request.id, decision: 'decline' }} submit={t('act.refuse')}>
                    <label className="studio-wide">{t('common.reason')}<textarea name="note" required maxLength={2000} /></label>
                  </ActionForm>
                </div>
              )}
              {request.own && <p className="muted">Vous êtes l’auteur de cette proposition : la décision revient à une autre personne.</p>}
            </section>
          ))}
        </Panel>
      )}
      <Panel title="Cours" id="cours">
        {data.courses.length === 0 ? <p>Aucun cours dans cette structure. Créez-les dans le catalogue des formations.</p> : (
          <Table label="Cours" head={[t('common.code'), t('common.name_of'), t('common.versions'), 'Offres']}>
            {data.courses.map(course => (
              <tr key={course.id}><td>{course.code}</td><td><a href={`${path}?course=${course.id}`}>{course.title}</a></td>
                <td>{course.versions.map(version => <span key={version.id} className="chip">v{version.number} {version.language} <State state={version.state} /></span>)}</td>
                <td>{course.offerings}</td></tr>
            ))}
          </Table>
        )}
      </Panel>
    </main>
  );
}
