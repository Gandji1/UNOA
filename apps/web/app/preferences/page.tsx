import type { Metadata } from 'next';
import { iamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { speak } from '@/lib/i18n/locale';
import { Crumbs, Field, Notice } from '@/lib/i18n/ui';
import { Hidden, Panel } from '../administration/forms';
import { learner } from '../apprendre/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('pref.title') };
}

// Time zones offered: those of the runtime, which is the IANA database, so a
// change of legal time is followed without a release (REQ-I18N-005).
const zones = Intl.supportedValuesOf('timeZone');

// Languages of the courses this person is enrolled in or teaches, shown to make
// plain that they are not the language of the interface (REQ-I18N-001).
async function courseLanguages(actor: string) {
  const settings = iamSettings();
  if (!settings) return [] as string[];
  const { rows } = await database(settings).query<{ language: string }>(`
    SELECT DISTINCT course.language FROM unoa.offering_member AS member
    JOIN unoa.course_offering AS offering ON offering.id = member.offering_id
    JOIN unoa.course_version AS version ON version.id = offering.version_id
    JOIN unoa.course ON course.id = version.course_id
    WHERE member.account_id = $1 AND member.removed_at IS NULL ORDER BY course.language
  `, [actor]).catch(() => ({ rows: [] as { language: string }[] }));
  return rows.map(row => row.language);
}

export default async function Preferences({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { actor } = await learner();
  const [{ t, format, resolved }, search, courses] = await Promise.all([speak(), searchParams, courseLanguages(actor)]);
  const names = new Intl.DisplayNames([resolved.language], { type: 'language' });
  const now = new Date();
  return (
    <main id="contenu" className="studio">
      <Crumbs t={t} trail={[{ href: '/espace', label: t('nav.my_space') }]} current={t('pref.title')} />
      <section className="studio-heading">
        <p className="eyebrow">{t('nav.my_space')}</p>
        <h1>{t('pref.title')}</h1>
        <p>{t('pref.lead')}</p>
      </section>
      <Notice t={t} error={search.error} message={search.message}  />

      <Panel title={t('pref.interface_language')} id="langue">
        <form method="post" action="/api/v1/me/preferences" className="studio-form">
          <Hidden values={{ return: '/preferences' }} />
          <Field label={t('pref.interface_language')} hint={t('pref.interface_language_help')}>
            <select name="langue" defaultValue={resolved.language}>
              {resolved.offered.map(item => (
                <option key={item.language} value={item.language}>{item.endonym} ({item.language})</option>
              ))}
            </select>
          </Field>
          <Field label={t('pref.time_zone')} hint={t('pref.time_zone_help')}>
            <select name="fuseau" defaultValue={resolved.timeZone}>
              {zones.map(zone => <option key={zone} value={zone}>{zone}</option>)}
            </select>
          </Field>
          <Field label={t('pref.date_style')}>
            <select name="dates" defaultValue={resolved.dateStyle}>
              <option value="long">{t('pref.date_style.long')}</option>
              <option value="short">{t('pref.date_style.short')}</option>
              <option value="numeric">{t('pref.date_style.numeric')}</option>
            </select>
          </Field>
          <div className="studio-wide"><button className="action" type="submit">{t('common.save')}</button></div>
        </form>
        <p className="studio-help">
          {t('pref.preview')} — {format.date(now, resolved.timeZone)} · {format.number(1234567.891)} · {format.percent(0.62)}
        </p>
      </Panel>

      <Panel title={t('pref.course_languages')} id="cours">
        <p className="studio-help">{t('pref.course_languages_help')}</p>
        {courses.length === 0
          ? <p className="card-note">{t('common.nothing_yet')}</p>
          : <ul>{courses.map(code => <li key={code}>{names.of(code) ?? code} ({code})</li>)}</ul>}
      </Panel>
    </main>
  );
}
