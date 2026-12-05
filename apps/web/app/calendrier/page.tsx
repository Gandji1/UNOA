import type { Metadata } from 'next';
import { formatInZone } from '@unoa/domain/time';
import { month } from '@/lib/students/dashboard';
import { Badge, Panel } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export const metadata: Metadata = { title: 'Mon calendrier' };
export const dynamic = 'force-dynamic';

type Search = { mois?: string; error?: string; message?: string };
const kinds: Record<string, [Key, 'info' | 'warn' | 'ok' | 'muted' | 'danger']> = {
  session: ['common.sitting', 'ok'], lesson: ['common.lesson', 'info'], assessment: ['common.paper', 'warn'], defense: ['common.defense', 'danger'], internship: ['common.internship', 'muted'],
};
const days = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const dayNumber = (date: Date) => date.getUTCDate();

export default async function Calendrier({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const view = await month(settings, actor, search.mois ?? null);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">Mon calendrier</span></nav>
      <section className="studio-heading"><p className="eyebrow">Calendrier universitaire</p><h1>{view.label}</h1>
        <p>Séances en direct, leçons à terminer, épreuves, soutenances et fins de stage : tout ce qui vous concerne, à sa date.</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <div className="studio-actions">
        <a className="secondary" href={`/calendrier?mois=${view.previous}`}>← Mois précédent</a>
        <a className="secondary" href="/calendrier">Ce mois-ci</a>
        <a className="secondary" href={`/calendrier?mois=${view.next}`}>Mois suivant →</a>
        <a className="action" href="/api/v1/lms/calendrier.ics" download>Ajouter à mon agenda (fichier .ics)</a>
      </div>

      <div className="calendar" role="table" aria-label={'Calendrier de ' + view.label}>
        <div className="calendar-head" role="row">{days.map(day => <span key={day} role="columnheader">{day.slice(0, 3)}<span className="sr">{day.slice(3)}</span></span>)}</div>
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

      <Panel title="Détail du mois" id="detail">
        {view.items.length === 0 ? <p>Aucun événement ce mois-ci.</p> : (
          <ul>{view.items.map(item => (
            <li key={item.kind + item.id}><Badge tone={kinds[item.kind][1]}>{t(kinds[item.kind][0])}</Badge>{' '}
              <a href={item.link}>{item.title}</a> <span className="muted">— {item.context}, {formatInZone(item.at, item.time_zone)}</span></li>
          ))}</ul>
        )}
      </Panel>
    </main>
  );
}
