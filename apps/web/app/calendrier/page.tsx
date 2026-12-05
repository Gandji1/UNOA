import type { Metadata } from 'next';
import { formatInZone } from '@unoa/domain/time';
import { month } from '@/lib/students/dashboard';
import { Badge, Panel } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('cal.title') };
}
export const dynamic = 'force-dynamic';

type Search = { mois?: string; error?: string; message?: string };
const kinds: Record<string, [Key, 'info' | 'warn' | 'ok' | 'muted' | 'danger']> = {
  session: ['common.sitting', 'ok'], lesson: ['common.lesson', 'info'], assessment: ['common.paper', 'warn'], defense: ['common.defense', 'danger'], internship: ['common.internship', 'muted'],
};
// The week's days are written by the reader's own language, never listed in the
// code: 2024-01-01 was a Monday, where the calendar starts its week.
const weekdays = (locale: string) => {
  const long = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  const short = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(Date.UTC(2024, 0, 1 + index));
    return { short: short.format(day), long: long.format(day) };
  });
};
const dayNumber = (date: Date) => date.getUTCDate();

export default async function Calendrier({ searchParams }: { searchParams: Promise<Search> }) {
  const { resolved, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const view = await month(settings, actor, search.mois ?? null);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('cal.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('cal.eyebrow')}</p><h1>{view.label}</h1>
        <p>{t('cal.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <div className="studio-actions">
        <a className="secondary" href={`/calendrier?mois=${view.previous}`}>{t('cal.previous_month')}</a>
        <a className="secondary" href="/calendrier">{t('cal.this_month')}</a>
        <a className="secondary" href={`/calendrier?mois=${view.next}`}>{t('cal.next_month')}</a>
        <a className="action" href="/api/v1/lms/calendrier.ics" download>{t('cal.add_to_agenda')}</a>
      </div>

      <div className="calendar" role="table" aria-label={t('cal.calendar_of') + view.label}>
        <div className="calendar-head" role="row">{weekdays(resolved.language).map(day => <span key={day.long} role="columnheader" aria-label={day.long}>{day.short}</span>)}</div>
        {view.weeks.map((week, index) => (
          <div className="calendar-week" role="row" key={index}>
            {week.map(day => {
              const iso = day.date.toISOString().slice(0, 10);
              return (
                <div key={iso} role="cell" className={`calendar-day${view.inMonth(day.date) ? '' : ' outside'}${iso === today ? ' today' : ''}`}>
                  <span className="calendar-number">{dayNumber(day.date)}</span>
                  <ul>
                    {day.items.map(item => (
                      <li key={item.kind + item.id}>
                        <a href={item.link} title={item.title}>
                          <Badge tone={kinds[item.kind][1]}>{t(kinds[item.kind][0])}</Badge> {item.title.slice(0, 40)}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <Panel title={t('cal.month_detail')} id="detail">
        {view.items.length === 0 ? <p>{t('cal.no_event')}</p> : (
          <ul>{view.items.map(item => (
            <li key={item.kind + item.id}><Badge tone={kinds[item.kind][1]}>{t(kinds[item.kind][0])}</Badge>{' '}
              <a href={item.link}>{item.title}</a> <span className="muted">— {item.context}, {formatInZone(item.at, item.time_zone)}</span></li>
          ))}</ul>
        )}
      </Panel>
    </main>
  );
}
