import 'server-only';
import type { IamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { ensure } from '@/lib/shared/validation';

// The learner's day: where to pick the course up again, what falls due, which
// session comes next, which marks have just been published. Everything is read
// from the records already kept by the platform — nothing new is stored.

export interface Agenda {
  id: string; kind: 'session' | 'lesson' | 'assessment' | 'defense' | 'internship';
  title: string; context: string; at: Date; ends_at: Date | null; link: string; time_zone: string;
}

export async function studentDashboard(settings: IamSettings, actor: string) {
  const store = database(settings);
  const [offerings, resume, dues, assessments, sessions, marks] = await Promise.all([
    store.query<{ id: string; label: string; course: string; role: string; state: string; time_zone: string; lessons: number; done: number }>(`
      SELECT offering.id, offering.label, version.title AS course, member.role, offering.state, offering.time_zone,
        (SELECT count(*)::int FROM unoa.lesson WHERE version_id = version.id) AS lessons,
        (SELECT count(*)::int FROM unoa.lesson_progress WHERE offering_id = offering.id AND account_id = $1) AS done
      FROM unoa.offering_member AS member
      JOIN unoa.course_offering AS offering ON offering.id = member.offering_id
      JOIN unoa.course_version AS version ON version.id = offering.course_version_id
      WHERE member.account_id = $1 AND member.removed_at IS NULL AND member.role = 'learner'
      ORDER BY offering.state, offering.starts_on DESC LIMIT 50`, [actor]),
    // The first lesson not yet finished of each promotion, in the order of the course.
    store.query<{ offering_id: string; lesson_id: string; title: string; course: string; offering: string; kind: string }>(`
      SELECT DISTINCT ON (offering.id) offering.id AS offering_id, lesson.id AS lesson_id, lesson.title, version.title AS course, offering.label AS offering, lesson.kind
      FROM unoa.offering_member AS member
      JOIN unoa.course_offering AS offering ON offering.id = member.offering_id AND offering.state = 'open'
      JOIN unoa.course_version AS version ON version.id = offering.course_version_id
      JOIN unoa.course_module AS module ON module.version_id = version.id
      JOIN unoa.lesson ON lesson.module_id = module.id
      WHERE member.account_id = $1 AND member.removed_at IS NULL AND member.role = 'learner'
        AND NOT EXISTS (SELECT 1 FROM unoa.lesson_progress WHERE offering_id = offering.id AND lesson_id = lesson.id AND account_id = $1)
      ORDER BY offering.id, module.ordinal, lesson.ordinal`, [actor]),
    store.query<{ offering_id: string; lesson_id: string; title: string; offering: string; due_at: Date; time_zone: string; done: boolean }>(`
      SELECT due.offering_id, due.lesson_id, lesson.title, offering.label AS offering, due.due_at, offering.time_zone,
        EXISTS (SELECT 1 FROM unoa.lesson_progress WHERE offering_id = due.offering_id AND lesson_id = due.lesson_id AND account_id = $1) AS done
      FROM unoa.lesson_due AS due
      JOIN unoa.lesson ON lesson.id = due.lesson_id
      JOIN unoa.course_offering AS offering ON offering.id = due.offering_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.role = 'learner' AND member.removed_at IS NULL
      WHERE due.due_at > now() - interval '7 days' ORDER BY due.due_at LIMIT 50`, [actor]),
    store.query<{ id: string; title: string; kind: string; offering: string; offering_id: string; opens_at: Date; closes_at: Date; time_zone: string; attempted: boolean; marked: boolean }>(`
      SELECT assessment.id, assessment.title, assessment.kind, offering.label AS offering, offering.id AS offering_id, assessment.opens_at, assessment.closes_at, offering.time_zone,
        EXISTS (SELECT 1 FROM unoa.attempt WHERE assessment_id = assessment.id AND (account_id = $1 OR $1 = ANY(team_members)) AND state = 'submitted') AS attempted,
        EXISTS (SELECT 1 FROM unoa.attempt JOIN unoa.grading ON grading.attempt_id = attempt.id
          WHERE attempt.assessment_id = assessment.id AND (attempt.account_id = $1 OR $1 = ANY(attempt.team_members))) AS marked
      FROM unoa.assessment
      JOIN unoa.course_offering AS offering ON offering.id = assessment.offering_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.role = 'learner' AND member.removed_at IS NULL
      WHERE assessment.state = 'published' AND assessment.closes_at > now() - interval '30 days' ORDER BY assessment.closes_at LIMIT 50`, [actor]),
    store.query<{ id: string; offering_id: string; title: string; offering: string; starts_at: Date; ends_at: Date; time_zone: string; state: string }>(`
      SELECT session.id, session.offering_id, session.title, offering.label AS offering, session.starts_at, session.ends_at, offering.time_zone, session.state
      FROM unoa.live_session AS session
      JOIN unoa.course_offering AS offering ON offering.id = session.offering_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.removed_at IS NULL
      WHERE session.state = 'scheduled' AND session.ends_at > now() - interval '7 days' ORDER BY session.starts_at LIMIT 50`, [actor]),
    // Marks published lately, through the copy of the learner.
    store.query<{ attempt_id: string; title: string; offering: string; total: string; created_at: Date }>(`
      SELECT attempt.id AS attempt_id, assessment.title, offering.label AS offering, grading.total, grading.created_at
      FROM unoa.grading
      JOIN unoa.attempt ON attempt.id = grading.attempt_id
      JOIN unoa.assessment ON assessment.id = attempt.assessment_id
      JOIN unoa.course_offering AS offering ON offering.id = assessment.offering_id
      WHERE (attempt.account_id = $1 OR $1 = ANY(attempt.team_members)) ORDER BY grading.created_at DESC LIMIT 10`, [actor]),
  ]);
  const now = Date.now();
  const soon = dues.rows.filter(row => !row.done && row.due_at.getTime() > now);
  const late = dues.rows.filter(row => !row.done && row.due_at.getTime() <= now);
  const toDo = assessments.rows.filter(row => !row.attempted && row.closes_at.getTime() > now && row.opens_at.getTime() <= now);
  return {
    offerings: offerings.rows,
    resume: resume.rows,
    dues: soon, late, assessments: assessments.rows, toDo,
    sessions: sessions.rows.filter(row => row.ends_at.getTime() > now),
    marks: marks.rows,
    figures: {
      courses: offerings.rows.filter(row => row.state === 'open').length,
      progress: offerings.rows.reduce((total, row) => total + row.lessons, 0)
        ? Math.round(offerings.rows.reduce((total, row) => total + row.done, 0) / offerings.rows.reduce((total, row) => total + row.lessons, 0) * 100)
        : null,
      toDo: toDo.length + soon.length,
      late: late.length,
      sessions: sessions.rows.filter(row => row.starts_at.getTime() > now).length,
    },
  };
}

/** Everything that has a date for this person, in one list: the university calendar. */
export async function agenda(settings: IamSettings, actor: string, from: Date, to: Date): Promise<Agenda[]> {
  const store = database(settings);
  const [sessions, dues, assessments, defenses, internships] = await Promise.all([
    store.query<{ id: string; offering_id: string; title: string; context: string; at: Date; ends_at: Date; time_zone: string }>(`
      SELECT session.id, session.offering_id, session.title, offering.label AS context, session.starts_at AS at, session.ends_at, offering.time_zone
      FROM unoa.live_session AS session
      JOIN unoa.course_offering AS offering ON offering.id = session.offering_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.removed_at IS NULL
      WHERE session.state = 'scheduled' AND session.starts_at BETWEEN $2 AND $3`, [actor, from, to]),
    store.query<{ id: string; offering_id: string; title: string; context: string; at: Date; time_zone: string }>(`
      SELECT due.lesson_id AS id, due.offering_id, lesson.title, offering.label AS context, due.due_at AS at, offering.time_zone
      FROM unoa.lesson_due AS due JOIN unoa.lesson ON lesson.id = due.lesson_id
      JOIN unoa.course_offering AS offering ON offering.id = due.offering_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.role = 'learner' AND member.removed_at IS NULL
      WHERE due.due_at BETWEEN $2 AND $3`, [actor, from, to]),
    store.query<{ id: string; offering_id: string; title: string; context: string; at: Date; time_zone: string }>(`
      SELECT assessment.id, assessment.offering_id, assessment.title, offering.label AS context, assessment.closes_at AS at, offering.time_zone
      FROM unoa.assessment JOIN unoa.course_offering AS offering ON offering.id = assessment.offering_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.removed_at IS NULL
      WHERE assessment.state = 'published' AND assessment.closes_at BETWEEN $2 AND $3`, [actor, from, to]),
    store.query<{ id: string; title: string; context: string; at: Date; time_zone: string }>(`
      SELECT defense.id, project.title, scope.label AS context, defense.starts_at AS at, scope.time_zone
      FROM unoa.defense JOIN unoa.thesis_project AS project ON project.id = defense.project_id
      JOIN unoa.scope ON scope.id = project.scope_id
      WHERE defense.state = 'scheduled' AND defense.starts_at BETWEEN $2 AND $3
        AND (project.author_id = $1 OR EXISTS (SELECT 1 FROM unoa.supervision WHERE project_id = project.id AND account_id = $1 AND ended_at IS NULL)
          OR EXISTS (SELECT 1 FROM unoa.defense_member WHERE defense_id = defense.id AND account_id = $1))`, [actor, from, to]),
    store.query<{ id: string; title: string; context: string; at: Date }>(`
      SELECT internship.id, internship.title, company.name AS context, internship.ends_on::timestamptz AS at
      FROM unoa.internship JOIN unoa.company ON company.id = internship.company_id
      WHERE internship.student_id = $1 AND internship.state IN ('active', 'report')
        AND internship.ends_on::timestamptz BETWEEN $2 AND $3`, [actor, from, to]),
  ]);
  const items: Agenda[] = [
    ...sessions.rows.map(row => ({ ...row, kind: 'session' as const, ends_at: row.ends_at, link: `/apprendre/${row.offering_id}/salle/${row.id}` })),
    ...dues.rows.map(row => ({ ...row, kind: 'lesson' as const, ends_at: null, link: `/apprendre/${row.offering_id}/lecon/${row.id}` })),
    ...assessments.rows.map(row => ({ ...row, kind: 'assessment' as const, ends_at: null, link: '/evaluations' })),
    ...defenses.rows.map(row => ({ ...row, kind: 'defense' as const, ends_at: null, link: '/memoires/mes' })),
    ...internships.rows.map(row => ({ ...row, kind: 'internship' as const, ends_at: null, time_zone: 'UTC', link: '/stages' })),
  ];
  return items.sort((a, b) => a.at.getTime() - b.at.getTime());
}

const fold = (line: string) => line.match(/.{1,73}/g)?.join('\r\n ') ?? line;
const stamp = (value: Date) => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/[;,]/g, match => '\\' + match).replace(/\n/g, '\\n');

/** The same agenda as a calendar file, to be opened in any diary application. */
export function calendarFile(items: Agenda[], origin: string) {
  const kinds: Record<Agenda['kind'], string> = {
    session: 'Séance en direct', lesson: 'Leçon à terminer', assessment: 'Clôture de l’épreuve', defense: 'Soutenance', internship: 'Fin du stage',
  };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UNOA//Calendrier universitaire//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:UNOA'];
  for (const item of items) {
    const end = item.ends_at ?? new Date(item.at.getTime() + 30 * 60_000);
    lines.push('BEGIN:VEVENT',
      `UID:${item.kind}-${item.id}@unoa`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(item.at)}`,
      `DTEND:${stamp(end)}`,
      fold(`SUMMARY:${escape(kinds[item.kind])} — ${escape(item.title)}`),
      fold(`DESCRIPTION:${escape(item.context)}`),
      fold(`URL:${origin}${item.link}`),
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

/** Month shown by the calendar screen, with its weeks and its items. */
export async function month(settings: IamSettings, actor: string, value: string | null) {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? '');
  const today = new Date();
  const year = match ? Number(match[1]) : today.getUTCFullYear();
  const index = match ? Number(match[2]) - 1 : today.getUTCMonth();
  ensure(index >= 0 && index <= 11 && year >= 2000 && year <= 2100, 400, 'Mois invalide');
  const first = new Date(Date.UTC(year, index, 1));
  const last = new Date(Date.UTC(year, index + 1, 0, 23, 59, 59));
  const items = await agenda(settings, actor, first, last);
  // Weeks start on Monday, as in the French academic calendar.
  const lead = (first.getUTCDay() + 6) % 7;
  const days: { date: Date; items: Agenda[] }[] = [];
  for (let at = -lead; at < last.getUTCDate() + ((7 - ((lead + last.getUTCDate()) % 7)) % 7); at++) {
    const date = new Date(Date.UTC(year, index, at + 1));
    days.push({ date, items: items.filter(item => item.at.toISOString().slice(0, 10) === date.toISOString().slice(0, 10)) });
  }
  const weeks: { date: Date; items: Agenda[] }[][] = [];
  for (let at = 0; at < days.length; at += 7) weeks.push(days.slice(at, at + 7));
  return {
    month: `${year}-${String(index + 1).padStart(2, '0')}`,
    label: new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first),
    previous: new Date(Date.UTC(year, index - 1, 1)).toISOString().slice(0, 7),
    next: new Date(Date.UTC(year, index + 1, 1)).toISOString().slice(0, 7),
    weeks, items, inMonth: (date: Date) => date.getUTCMonth() === index,
  };
}
