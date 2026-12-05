import 'server-only';
import type { IamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { boundedText, ensure, language, numeric, optional, Problem, text, uuid, type Input } from '@/lib/shared/validation';
import { audit, transaction, type Queryable } from '@/lib/server/db';
import { dispatch } from '@/lib/notifications/store';
import type { Key } from '@unoa/domain/i18n';

// Teaching dashboard: everything a teacher needs in one place — the courses
// they teach or write, their learners, the copies waiting for a mark, the live
// sessions to come, the figures of their teaching, and a way to propose a new
// course to the head of their department.

export const requestStates: Record<string, Key> = { submitted: 'staff.request_states.submitted', accepted: 'staff.request_states.accepted', declined: 'staff.request_states.declined', withdrawn: 'staff.request_states.withdrawn' };

export async function teacherDashboard(settings: IamSettings, actor: string) {
  const store = database(settings);
  const [offerings, drafts, sessions, grading, obligations, requests, scopes, publications] = await Promise.all([
    // Courses taught, with their learners and their progress.
    store.query<{ id: string; label: string; course: string; role: string; state: string; starts_on: string; ends_on: string; learners: number; lessons: number; done: number }>(`
      SELECT offering.id, offering.label, version.title AS course, member.role, offering.state, offering.starts_on::text, offering.ends_on::text,
        (SELECT count(*)::int FROM unoa.offering_member AS learner WHERE learner.offering_id = offering.id AND learner.role = 'learner' AND learner.removed_at IS NULL) AS learners,
        (SELECT count(*)::int FROM unoa.lesson WHERE version_id = version.id) AS lessons,
        (SELECT count(*)::int FROM unoa.lesson_progress AS progress JOIN unoa.offering_member AS learner ON learner.offering_id = offering.id
          AND learner.account_id = progress.account_id AND learner.role = 'learner' AND learner.removed_at IS NULL
          WHERE progress.offering_id = offering.id) AS done
      FROM unoa.offering_member AS member
      JOIN unoa.course_offering AS offering ON offering.id = member.offering_id
      JOIN unoa.course_version AS version ON version.id = offering.course_version_id
      WHERE member.account_id = $1 AND member.role IN ('teacher', 'tutor') AND member.removed_at IS NULL
      ORDER BY offering.state, offering.starts_on DESC LIMIT 100`, [actor]),
    // Versions being written or reviewed by this teacher.
    store.query<{ id: string; number: number; title: string; state: string; course: string; code: string; modules: number; lessons: number; scope_id: string }>(`
      SELECT version.id, version.number, version.title, version.state, course.title AS course, course.code, course.owner_scope_id AS scope_id,
        (SELECT count(*)::int FROM unoa.course_module WHERE version_id = version.id) AS modules,
        (SELECT count(*)::int FROM unoa.lesson WHERE version_id = version.id) AS lessons
      FROM unoa.course_version AS version JOIN unoa.course ON course.id = version.course_id
      WHERE version.author_id = $1 AND version.state IN ('draft', 'review') ORDER BY version.created_at DESC LIMIT 50`, [actor]),
    // Live sessions to come on the offerings of this teacher.
    store.query<{ id: string; offering_id: string; title: string; starts_at: Date; ends_at: Date; state: string; offering: string; time_zone: string }>(`
      SELECT session.id, session.offering_id, session.title, session.starts_at, session.ends_at, session.state, offering.label AS offering, offering.time_zone
      FROM unoa.live_session AS session JOIN unoa.course_offering AS offering ON offering.id = session.offering_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.role IN ('teacher', 'tutor') AND member.removed_at IS NULL
      WHERE session.ends_at > now() - interval '1 day' AND session.state <> 'cancelled' ORDER BY session.starts_at LIMIT 20`, [actor]),
    // Copies submitted and not yet marked, on assessments of these offerings.
    store.query<{ assessment_id: string; title: string; offering: string; offering_id: string; kind: string; closes_at: Date; waiting: number }>(`
      SELECT assessment.id AS assessment_id, assessment.title, offering.label AS offering, offering.id AS offering_id, assessment.kind, assessment.closes_at,
        count(attempt.id)::int AS waiting
      FROM unoa.assessment JOIN unoa.course_offering AS offering ON offering.id = assessment.offering_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $1 AND member.role IN ('teacher', 'tutor') AND member.removed_at IS NULL
      JOIN unoa.attempt ON attempt.assessment_id = assessment.id AND attempt.state = 'submitted'
      WHERE NOT EXISTS (SELECT 1 FROM unoa.grading WHERE grading.attempt_id = attempt.id)
      GROUP BY assessment.id, assessment.title, offering.label, offering.id, assessment.kind, assessment.closes_at
      ORDER BY assessment.closes_at LIMIT 50`, [actor]),
    store.query<{ id: string; label: string; due_on: string; course: string; done_at: Date | null }>(`
      SELECT obligation.id, obligation.label, obligation.due_on::text, course.title AS course, obligation.done_at
      FROM unoa.teaching_obligation AS obligation
      JOIN unoa.teaching_assignment AS assignment ON assignment.id = obligation.assignment_id
      JOIN unoa.teacher_contract AS contract ON contract.id = assignment.contract_id
      LEFT JOIN unoa.course_offering AS offering ON offering.id = assignment.offering_id
      LEFT JOIN unoa.course_version AS version ON version.id = offering.course_version_id
      LEFT JOIN unoa.course ON course.id = version.course_id
      WHERE contract.account_id = $1 AND obligation.done_at IS NULL ORDER BY obligation.due_on LIMIT 20`, [actor]),
    store.query<{ id: string; code: string; title: string; state: string; scope: string; decision_note: string | null; course_id: string | null; created_at: Date }>(`
      SELECT request.id, request.code, request.title, request.state, scope.label AS scope, request.decision_note, request.course_id, request.created_at
      FROM unoa.course_request AS request JOIN unoa.scope ON scope.id = request.scope_id
      WHERE request.proposed_by = $1 ORDER BY request.created_at DESC LIMIT 50`, [actor]),
    // Departments where this teacher may propose a course.
    store.query<{ id: string; label: string }>(`SELECT scope.id, scope.label FROM unoa.scope JOIN unoa.scope_type AS kind ON kind.code = scope.type_code
      WHERE kind.nature IN ('institution', 'academic_unit') AND unoa.has_scope_permission($1, 'lms.propose', scope.id) ORDER BY scope.label LIMIT 50`, [actor]),
    store.query<{ publications: string | null }>('SELECT publications FROM unoa.teacher_profile WHERE account_id = $1', [actor]),
  ]);
  const learners = offerings.rows.reduce((total, item) => total + item.learners, 0);
  const expected = offerings.rows.reduce((total, item) => total + item.learners * item.lessons, 0);
  const done = offerings.rows.reduce((total, item) => total + item.done, 0);
  return {
    offerings: offerings.rows, drafts: drafts.rows, sessions: sessions.rows, grading: grading.rows, obligations: obligations.rows,
    requests: requests.rows, scopes: scopes.rows, publications: publications.rows[0]?.publications ?? null,
    figures: {
      offerings: offerings.rows.filter(item => item.state === 'open').length,
      learners,
      lessons: offerings.rows.reduce((total, item) => total + item.lessons, 0),
      progress: expected ? Math.round(done / expected * 100) : null,
      waiting: grading.rows.reduce((total, item) => total + item.waiting, 0),
      sessions: sessions.rows.filter(item => item.state === 'scheduled').length,
      drafts: drafts.rows.length,
    },
  };
}

/** Learners of one offering, with their progress — the teacher's class list. */
export async function classList(settings: IamSettings, actor: string, offeringId: string) {
  const store = database(settings);
  const id = uuid(offeringId);
  const { rows: [teaching] } = await store.query(`SELECT 1 FROM unoa.offering_member WHERE offering_id = $1 AND account_id = $2
    AND role IN ('teacher', 'tutor') AND removed_at IS NULL`, [id, actor]);
  ensure(teaching, 403, 'Liste réservée à l’équipe pédagogique de cette offre');
  const [offering, learners] = await Promise.all([
    store.query<{ label: string; course: string; lessons: number }>(`SELECT offering.label, version.title AS course,
      (SELECT count(*)::int FROM unoa.lesson WHERE version_id = version.id) AS lessons
      FROM unoa.course_offering AS offering JOIN unoa.course_version AS version ON version.id = offering.course_version_id WHERE offering.id = $1`, [id]),
    store.query<{ account_id: string; name: string | null; added_at: Date; done: number; last_seen: Date | null; submitted: number; marked: number }>(`
      SELECT member.account_id, member.display_name AS name, member.added_at,
        (SELECT count(*)::int FROM unoa.lesson_progress WHERE offering_id = $1 AND account_id = member.account_id) AS done,
        (SELECT max(completed_at) FROM unoa.lesson_progress WHERE offering_id = $1 AND account_id = member.account_id) AS last_seen,
        (SELECT count(*)::int FROM unoa.attempt JOIN unoa.assessment ON assessment.id = attempt.assessment_id
          WHERE assessment.offering_id = $1 AND attempt.account_id = member.account_id AND attempt.state = 'submitted') AS submitted,
        (SELECT count(*)::int FROM unoa.attempt JOIN unoa.assessment ON assessment.id = attempt.assessment_id
          JOIN unoa.grading ON grading.attempt_id = attempt.id
          WHERE assessment.offering_id = $1 AND attempt.account_id = member.account_id) AS marked
      FROM unoa.offering_member AS member WHERE member.offering_id = $1 AND member.role = 'learner' AND member.removed_at IS NULL
      ORDER BY member.display_name NULLS LAST LIMIT 500`, [id]),
  ]);
  ensure(offering.rows[0], 404, 'Offre introuvable');
  return { offering: { id, ...offering.rows[0] }, learners: learners.rows };
}

async function requestOf(store: Queryable, id: unknown) {
  const { rows } = await store.query<{ id: string; scope_id: string; code: string; title: string; state: string; proposed_by: string; language: string;
    objectives: string; summary: string; expected_hours: string | null }>('SELECT * FROM unoa.course_request WHERE id = $1 FOR UPDATE', [uuid(id)]);
  ensure(rows[0], 404, 'Proposition introuvable');
  return rows[0];
}

export async function courseRequestAction(settings: IamSettings, actor: string, action: string, input: Input, correlation: string) {
  return transaction(settings, 'unoa.lms.requests', async store => {
    if (action === 'propose') {
      const scopeId = uuid(input.scopeId);
      const { rows: [allowed] } = await store.query<{ ok: boolean }>("SELECT unoa.has_scope_permission($1, 'lms.propose', $2) AS ok", [actor, scopeId]);
      ensure(allowed?.ok, 403, 'Proposition réservée aux enseignants de cette composante');
      const code = boundedText(input.code, 32, 'Code').trim().toUpperCase();
      ensure(/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(code), 400, 'Code : lettres, chiffres, point, tiret');
      const summary = boundedText(input.summary, 4000, 'Présentation');
      ensure(summary.trim().length >= 20, 400, 'Présentez le cours en quelques phrases');
      const { rows: [twin] } = await store.query('SELECT 1 FROM unoa.course WHERE owner_scope_id = $1 AND lower(code) = lower($2)', [scopeId, code]);
      ensure(!twin, 409, 'Un cours porte déjà ce code dans cette composante');
      const { rows } = await store.query<{ id: string }>(`INSERT INTO unoa.course_request(scope_id, code, title, summary, objectives, audience, expected_hours, language, proposed_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`, [scopeId, code, boundedText(input.title, 200, 'Intitulé'), summary,
        boundedText(input.objectives, 4000, 'Objectifs'), optional(input.audience, text(1000, 'Public')),
        optional(input.expectedHours, value => { const hours = numeric(value); ensure(hours > 0 && hours < 100000, 400, 'Volume horaire invalide'); return hours; }),
        language(input.language ?? 'fr'), actor]).catch(error => {
        if (error?.code === '23505') throw new Problem(409, 'Une proposition avec ce code est déjà en examen');
        throw error;
      });
      const { rows: heads } = await store.query<{ id: string }>("SELECT id FROM unoa.scope_people($1, 'catalog.write') WHERE id <> $2 LIMIT 50", [scopeId, actor]);
      await dispatch(store, { event: 'lms.course_proposed', scopeId, recipients: heads.map(row => row.id), correlation,
        values: { title: String(input.title) }, link: '/administration/cours' });
      await audit(store, actor, scopeId, 'lms.course_proposed', correlation, rows[0].id);
      return { requestId: rows[0].id };
    }
    const request = await requestOf(store, input.requestId);
    if (action === 'withdraw-request') {
      ensure(request.proposed_by === actor, 403, 'Retrait par l’auteur de la proposition');
      ensure(request.state === 'submitted', 409, 'Proposition déjà décidée');
      await store.query("UPDATE unoa.course_request SET state = 'withdrawn' WHERE id = $1", [request.id]);
      return { requestId: request.id };
    }
    if (action === 'decide-request') {
      const { rows: [allowed] } = await store.query<{ ok: boolean }>("SELECT unoa.has_scope_permission($1, 'catalog.write', $2) AS ok", [actor, request.scope_id]);
      ensure(allowed?.ok, 403, 'Décision réservée au responsable du catalogue de la composante');
      ensure(request.proposed_by !== actor, 403, 'La décision revient à une autre personne que l’auteur');
      ensure(request.state === 'submitted', 409, 'Proposition déjà décidée');
      const accepted = input.decision === 'accept';
      const note = optional(input.note, text(2000, 'Observation'));
      ensure(accepted || note, 400, 'Motivez le refus');
      if (!accepted) {
        await store.query("UPDATE unoa.course_request SET state = 'declined', decision_note = $2, decided_by = $3, decided_at = now() WHERE id = $1", [request.id, note, actor]);
      } else {
        // The course belongs to the department; its establishment is set by the base itself.
        const { rows: [course] } = await store.query<{ id: string }>(`INSERT INTO unoa.course(owner_scope_id, code, title, description, created_by)
          VALUES ($1, $2, $3, $4, $5) RETURNING id`, [request.scope_id, request.code, request.title, request.summary.slice(0, 2000), actor]);
        const { rows: [version] } = await store.query<{ id: string }>(`INSERT INTO unoa.course_version(course_id, number, language, title, objectives, expected_hours, author_id)
          VALUES ($1, 1, $2, $3, $4, $5, $6) RETURNING id`, [course.id, request.language, request.title, request.objectives, request.expected_hours, request.proposed_by]);
        await store.query("UPDATE unoa.course_request SET state = 'accepted', decision_note = $2, decided_by = $3, decided_at = now(), course_id = $4 WHERE id = $1",
          [request.id, note, actor, course.id]);
        await audit(store, actor, request.scope_id, 'lms.course_created', correlation, version.id);
      }
      await dispatch(store, { event: 'lms.course_decided', scopeId: request.scope_id, recipients: [request.proposed_by], correlation,
        values: { title: request.title, decision: accepted ? 'acceptée' : 'refusée' }, link: '/enseignement' });
      return { requestId: request.id };
    }
    throw new Problem(404, 'Opération inconnue');
  });
}

/** Proposals waiting for the head of a department. */
export async function pendingRequests(store: Queryable, actor: string, scopeId: string) {
  const { rows } = await store.query<{ id: string; code: string; title: string; summary: string; objectives: string; audience: string | null;
    expected_hours: string | null; language: string; author: string | null; created_at: Date; own: boolean }>(`
    SELECT request.id, request.code, request.title, request.summary, request.objectives, request.audience, request.expected_hours, request.language,
      account.display_name AS author, request.created_at, request.proposed_by = $2 AS own
    FROM unoa.course_request AS request JOIN unoa.account ON account.id = request.proposed_by
    WHERE request.scope_id = $1 AND request.state = 'submitted' ORDER BY request.created_at`, [scopeId, actor]);
  return rows;
}
