import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { currentSite } from '@/lib/site/store';
import { modalityLabels, publicCatalogue } from '@/lib/short/store';
import { ActionForm } from '../administration/forms';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('nav.short_programs') };
}
export const dynamic = 'force-dynamic';

export default async function FormationsCourtes({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const settings = iamSettings();
  const site = settings ? await currentSite() : null;
  const courses = settings ? await publicCatalogue(settings, site?.scope_id ?? null).catch(() => []) : [];
  const search = await searchParams;
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('nav.short_programs')}</h1>
        <p>{t('pcpd.lead')} <strong>{t('pcpd.never_state_diploma')}</strong>.</p>
        {search.error && <p className="studio-notice" role="alert">{t('pcpd.cannot_enrol')}</p>}
        {search.message === 'saved' && <p className="studio-notice success" role="status">{t('pcpd.enrolled')}</p>}
        {courses.length === 0 ? <p>{t('pcpd.none')}</p> : courses.map(course => (
          <article key={course.id} className="program-card">
            <p className="eyebrow">{course.scope_label} · {Number(course.duration_hours)} h</p>
            <h2>{course.title}</h2>
            <p>{course.description}</p>
            {course.audience && <p className="muted">{t('pcpd.audience', { audience: course.audience })}</p>}
            {course.competencies.length > 0 && <p>{t('pcpd.skills', { skills: course.competencies.join(', ') })}</p>}
            <ul>{course.modules.map((module, index) => <li key={index}>{t('pcpd.module_line', { title: module.title, hours: module.hours })}</li>)}</ul>
            {course.sessions.length === 0 ? <p className="muted">{t('pcpd.no_session')}</p> : <ul>{course.sessions.map(session => (
              <li key={session.id}>{t('pcpd.session_line', { label: session.label, modality: t(modalityLabels[session.modality]), from: session.starts_on, to: session.ends_on, price: session.priceText })}
                {session.seats !== null ? t('pcpd.seats', { count: Math.max(0, session.seats) }) : ''}
                <ActionForm inline action="/api/v1/short/enrol" back="/formations-courtes" hidden={{ sessionId: session.id }} submit={t('pcpd.enrol')} /></li>
            ))}</ul>}
          </article>
        ))}
        <p><a href="/formations-courtes/mes">{t('mcpd.title')}</a></p>
      </section>
    </main>
  );
}
