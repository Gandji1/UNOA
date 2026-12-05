import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatOffset } from '@unoa/domain/learning';
import { formatInZone } from '@unoa/domain/time';
import { Problem } from '@/lib/shared/validation';
import { scopeIdFormat } from '@/lib/iam/settings';
import { lessonView } from '@/lib/lms/offerings';
import { Markup } from '@/lib/lms/markup';
import { ActionForm, Badge } from '../../../../administration/forms';
import { learner } from '../../../session';
import { Player } from './player';
import { playerKeys } from '@/lib/i18n/screens';
import { Notice } from '@/lib/i18n/ui';
import { dictate, speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('common.lesson') };
}
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string; lessonId: string }>; searchParams: Promise<{ error?: string; message?: string }> };

const files = '/api/v1/lms/files/';

export default async function Lesson({ params, searchParams }: Props) {
  const { t } = await speak();
  const { id, lessonId } = await params;
  if (!scopeIdFormat.test(id) || !scopeIdFormat.test(lessonId)) notFound();
  const { settings, actor } = await learner();
  const search = await searchParams;
  let view;
  try {
    view = await lessonView(settings, actor, id, lessonId);
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return <main id="contenu" className="studio"><section className="studio-panel"><h1>{t('common.lesson')}</h1>
      <p>{error.status === 423 ? t('les.locked') : t('les.forbidden')}</p>
      <p><a href={`/apprendre/${id}`}>{t('les.back_to_course')}</a></p></section></main>;
  }
  const { offering, lesson, lessons, completed, note, dues } = view;
  const back = `/apprendre/${offering.id}/lecon/${lesson.id}`;
  const index = lessons.findIndex(item => item.id === lesson.id);
  const next = lessons[index + 1];
  const due = dues.find(item => item.lesson_id === lesson.id);
  const done = completed.includes(lesson.id);
  return (
    <main id="contenu" className="studio lesson">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/apprendre">{t('nav.my_courses')}</a> › <a href={`/apprendre/${offering.id}`}>{offering.title}</a> ›{' '}
        <span aria-current="page">{lesson.title}</span></nav>
      <Notice t={t} error={search.error} message={search.message} />
      <article className="studio-panel">
        <h1>{lesson.title}</h1>
        <p className="badges">{lesson.expected_minutes && <Badge tone="muted">{lesson.expected_minutes} min</Badge>}
          {due && <Badge tone="warn">{t('les.deadline', { at: formatInZone(due.due_at, offering.time_zone) })}</Badge>}
          {done && <Badge tone="ok">{t('state.ended_f')}</Badge>}</p>
        {(lesson.kind === 'video' || lesson.kind === 'audio') && (lesson.media_url || lesson.asset_id) && (
          <Player said={await dictate(playerKeys)} kind={lesson.kind} src={lesson.asset_id ? files + lesson.asset_id : lesson.media_url!}
            captions={lesson.captions_asset_id ? files + lesson.captions_asset_id : lesson.captions_url}
            captionsLanguage={lesson.captions_language ?? offering.language} chapters={lesson.chapters} title={lesson.title}
            lessonId={lesson.id} offeringId={offering.id} resumable={offering.role === 'learner'} />
        )}
        {lesson.chapters.length > 0 && lesson.kind !== 'video' && lesson.kind !== 'audio' &&
          <ul>{lesson.chapters.map(item => <li key={item.at}>{formatOffset(item.at)} {item.title}</li>)}</ul>}
        {lesson.kind === 'document' && lesson.asset_id && (
          <>
            {lesson.asset_format === 'pdf'
              ? <object className="document-frame" data={files + lesson.asset_id} type="application/pdf" aria-label={lesson.title}>
                  <p><a className="secondary" href={files + lesson.asset_id}>{t('les.open_document')}</a></p>
                </object>
              : lesson.asset_kind === 'image'
                ? <figure className="markup-figure">{/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={files + lesson.asset_id} alt={lesson.title} /></figure>
                : null}
            <p><a className="secondary" href={files + lesson.asset_id} rel="noopener noreferrer"
              {...(lesson.downloadable ? { download: '' } : {})}>{t('les.download', { title: lesson.asset_title ?? '' })}</a></p>
          </>
        )}
        {(lesson.kind === 'document' || lesson.kind === 'link') && lesson.media_url && (
          <p><a className="secondary" href={lesson.media_url} rel="noopener noreferrer" target="_blank"
            {...(lesson.downloadable ? { download: '' } : {})}>{lesson.kind === 'document' ? t('les.open_document') : t('les.open_resource')}</a></p>
        )}
        {lesson.body && <Markup source={lesson.body} />}
        {lesson.transcript && <details><summary>{t('studio.transcript')}</summary><p className="transcript">{lesson.transcript}</p></details>}
        <p className="muted">Droits : {lesson.rights}</p>
        <div className="studio-actions">
          {offering.role === 'learner' && !done && (
            <ActionForm inline action={`/api/v1/lms/offerings/${offering.id}/progress`} back={next ? `/apprendre/${offering.id}/lecon/${next.id}` : `/apprendre/${offering.id}`}
              hidden={{ lessonId: lesson.id }} submit={t('les.mark_done')} />
          )}
          {next && <a className="secondary" href={`/apprendre/${offering.id}/lecon/${next.id}`}>{t('les.next')}</a>}
        </div>
      </article>
      {offering.role && (
        <section className="studio-panel" aria-labelledby="notes">
          <h2 id="notes">{t('les.my_notes')}</h2>
          <p className="studio-help">{t('les.private_notes')}</p>
          <ActionForm action={`/api/v1/lms/offerings/${offering.id}/notes`} back={back} hidden={{ lessonId: lesson.id }} submit={t('common.save')}>
            <label className="studio-wide">{t('les.notes')}<textarea name="body" maxLength={20000} rows={5} defaultValue={note?.body ?? ''} /></label>
            <label className="studio-checkbox"><input type="checkbox" name="bookmarked" defaultChecked={note?.bookmarked ?? false} /> {t('les.bookmark')}</label>
          </ActionForm>
        </section>
      )}
    </main>
  );
}
