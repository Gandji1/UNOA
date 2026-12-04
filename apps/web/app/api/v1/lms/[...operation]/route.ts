import { NextResponse, type NextRequest } from 'next/server';
import { Problem } from '@/lib/shared/validation';
import { studioGet, studioPost } from '@/lib/server/route';
import { forumAction, forumThread } from '@/lib/lms/forum';
import { closeOffering, completeLesson, createOffering, lessonView, manageMember, myOfferings, offeringView, saveNote, setDue } from '@/lib/lms/offerings';
import { courseDetails, courseVersionDetails, createCourseVersion, editCourseVersion, exportCourseVersion, importCourseVersion, lmsContexts, lmsOverview, removeFromCourseVersion, transitionCourseVersion } from '@/lib/lms/studio';
import { markRead, notifications } from '@/lib/notifications/store';
import { assetAction, assetFile, assetMime, uploadAsset } from '@/lib/lms/assets';
import { saveDraft } from '@/lib/lms/studio';
import { classList, courseRequestAction, teacherDashboard } from '@/lib/teachers/studio';
import { agenda, calendarFile } from '@/lib/students/dashboard';

type RouteContext = { params: Promise<{ operation: string[] }> };
const options = {
  path: '/api/v1/lms', studio: '/administration/cours', denial: 'lms.access', label: 'lms', returns: ['/apprendre', '/espace'],
  // A teaching video may be large; the media library accepts up to 200 MB.
  multipart: 201 * 1024 * 1024,
};

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { operation } = await params;
  let file: { body: Uint8Array; name: string; type: string; inline: boolean } | null = null;
  const response = await studioGet(request, operation, options, async ({ settings, actor }, query) => {
    const [resource, id, action, extra] = operation;
    if (resource === 'scopes' && operation.length === 1) {
      const scopeId = query.get('scopeId');
      return scopeId ? lmsOverview(settings, actor, scopeId) : { scopes: await lmsContexts(settings, actor) };
    }
    if (resource === 'courses' && operation.length === 2) return courseDetails(settings, actor, id);
    if (resource === 'course-versions' && operation.length === 2) return courseVersionDetails(settings, actor, id);
    if (resource === 'course-versions' && action === 'export') return exportCourseVersion(settings, actor, id);
    if (resource === 'offerings' && operation.length === 1) return { offerings: await myOfferings(settings, actor) };
    if (resource === 'offerings' && operation.length === 2) return offeringView(settings, actor, id);
    if (resource === 'offerings' && action === 'lessons' && extra) return lessonView(settings, actor, id, extra);
    if (resource === 'offerings' && action === 'threads' && extra) return forumThread(settings, actor, id, extra);
    if (resource === 'notifications') return { notifications: await notifications(settings, actor) };
    if (resource === 'teaching' && operation.length === 1) return teacherDashboard(settings, actor);
    // The university calendar as a file, to be opened in any diary application.
    if (resource === 'calendrier.ics' && operation.length === 1) {
      const now = new Date();
      const items = await agenda(settings, actor, new Date(now.getTime() - 30 * 864e5), new Date(now.getTime() + 180 * 864e5));
      file = { body: new TextEncoder().encode(calendarFile(items, settings.origin.origin)), name: 'unoa.ics', type: 'text/calendar; charset=utf-8', inline: false };
      return {};
    }
    if (resource === 'offerings' && action === 'learners') return classList(settings, actor, id);
    if (resource === 'files' && operation.length === 2) {
      const asset = await assetFile(settings, actor, id);
      // Images, PDF, audio, video and captions are displayed in place; office files are downloaded.
      const inline = ['pdf', 'png', 'jpg', 'webp', 'svg', 'mp3', 'ogg', 'mp4', 'webm', 'vtt', 'txt'].includes(asset.format);
      file = { body: new Uint8Array(asset.content), name: asset.filename.replace(/[^\w.\-]/g, '_'), type: assetMime(asset.format), inline };
      return {};
    }
    return null;
  });
  if (!file) return response;
  const found = file as { body: Uint8Array; name: string; type: string; inline: boolean };
  return new NextResponse(found.body as BodyInit, { headers: {
    'Content-Type': found.type,
    'Content-Disposition': `${found.inline ? 'inline' : 'attachment'}; filename="${found.name}"`,
    'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; sandbox",
  } });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { operation } = await params;
  return studioPost(request, operation, { ...options, repeated: [] }, async ({ settings, actor, correlation }, input) => {
    const [resource, id, action] = operation;
    if (resource === 'courses' && action === 'versions') return createCourseVersion(settings, actor, id, input, correlation);
    if (resource === 'courses' && action === 'import') return importCourseVersion(settings, actor, id, input, correlation);
    if (resource === 'files' && operation.length === 1) return uploadAsset(settings, actor, input, correlation);
    if (resource === 'course-requests' && operation.length === 2) return courseRequestAction(settings, actor, id, input, correlation);
    if (resource === 'files' && ['archive-file', 'describe-file'].includes(id)) return assetAction(settings, actor, id, input, correlation);
    if (resource === 'course-versions' && action === 'draft') return saveDraft(settings, actor, id, input);
    if (resource === 'course-versions' && ['update', 'modules', 'lessons', 'update-lesson', 'update-module', 'move'].includes(action)) {
      return editCourseVersion(settings, actor, id, action, input, correlation);
    }
    if (resource === 'course-versions' && action === 'remove') return removeFromCourseVersion(settings, actor, id, input, correlation);
    if (resource === 'course-versions' && ['submit', 'review', 'derive'].includes(action)) {
      return transitionCourseVersion(settings, actor, id, action, input, correlation);
    }
    if (resource === 'course-versions' && action === 'offerings') return createOffering(settings, actor, id, input, correlation);
    if (resource === 'offerings' && action === 'members') return manageMember(settings, actor, id, input, correlation);
    if (resource === 'offerings' && action === 'close') return closeOffering(settings, actor, id, correlation);
    if (resource === 'offerings' && action === 'progress') return completeLesson(settings, actor, id, input, correlation);
    if (resource === 'offerings' && action === 'notes') return saveNote(settings, actor, id, input, correlation);
    if (resource === 'offerings' && action === 'dues') return setDue(settings, actor, id, input, correlation);
    if (resource === 'offerings' && ['threads', 'posts', 'hide', 'lock'].includes(action)) {
      return forumAction(settings, actor, id, action, input, correlation);
    }
    if (resource === 'notifications' && action === 'read') return markRead(settings, actor, id);
    throw new Problem(404, 'Opération inconnue');
  });
}
