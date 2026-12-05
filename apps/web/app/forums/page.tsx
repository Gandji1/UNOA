import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { cookieName, iamSettings } from '@/lib/iam/settings';
import { sessionAccount } from '@/lib/iam/sessions';
import { publicEvents } from '@/lib/b2b/store';
import { ActionForm, Badge } from '../administration/forms';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('nav.forums') };
}
export const dynamic = 'force-dynamic';


export default async function Forums({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const search = await searchParams;
  const settings = iamSettings();
  if (!settings) return <main id="contenu" className="page"><p>{t('job.service_soon')}</p></main>;
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  const events = await publicEvents(settings, actor).catch(() => []);
  return (
    <main id="contenu" className="page">
      <section className="panel">
        <h1>{t('nav.forums')}</h1>
        <p className="muted">{t('fair.lead')}</p>
        <Notice t={t} error={search.error} message={search.message} />
        {events.length === 0 ? <p>{t('fair.none')}</p> : events.map(event => (
          <section key={event.id} className="studio-panel" aria-labelledby={'f-' + event.id}>
            <h2 id={'f-' + event.id}>{event.title}</h2>
            <p className="muted">{moment(event.starts_at)} → {moment(event.ends_at)} · {event.online ? t('mode.online') : event.place}</p>
            <p>{event.description}</p>
            {actor && (event.registered ? <Badge tone="ok">{t('credit.enrolled')}</Badge> : <ActionForm inline action="/api/v1/b2b/register-event" back="/forums" hidden={{ eventId: event.id }} submit={t('fair.register')} />)}
            {!actor && <p><a href="/connexion">{t('job.sign_in')}</a> pour vous inscrire et laisser un message aux entreprises.</p>}
            {event.stands.length === 0 ? <p>{t('fair.stands_soon')}</p> : (
              <ul className="program-grid">{event.stands.map(stand => (
                <li key={stand.id} className="program-card">
                  <h3>{stand.company}</h3>
                  <p>{stand.pitch}</p>
                  {stand.offers.length > 0 && <p>Offres : {stand.offers.map((offer, index) => <span key={offer.id}>{index > 0 && ', '}<a href={'/offres?id=' + offer.id}>{offer.title}</a></span>)}</p>}
                  {stand.meeting_url && <p><a href={stand.meeting_url} rel="noopener noreferrer">{t('fair.join_stand')}</a></p>}
                  {actor && (stand.contacted ? <Badge tone="ok">{t('fair.message_sent')}</Badge> : (
                    <ActionForm action="/api/v1/b2b/contact" back="/forums" hidden={{ standId: stand.id }} submit={t('fair.leave_details')}>
                      <label className="studio-wide">{t('common.message')}<input name="message" required maxLength={2000} /></label>
                      <label className="studio-check studio-wide"><input type="checkbox" name="consent" required /> {t('fair.consent')}</label>
                    </ActionForm>
                  ))}
                </li>
              ))}</ul>
            )}
          </section>
        ))}
      </section>
    </main>
  );
}
