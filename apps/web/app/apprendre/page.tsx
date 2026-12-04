import type { Metadata } from 'next';
import { formatInZone } from '@unoa/domain/time';
import { myOfferings } from '@/lib/lms/offerings';
import { studentDashboard } from '@/lib/students/dashboard';
import { assessmentKindLabels } from '@/lib/assessments/store';
import { notifications } from '@/lib/notifications/store';
import { ActionForm, Badge, formatTime, Notice, Panel } from '../administration/forms';
import { learner, roleLabels } from './session';

export const metadata: Metadata = { title: 'Mes cours' };
export const dynamic = 'force-dynamic';

const lessonKind: Record<string, string> = { page: 'lecture', video: 'vidéo', audio: 'audio', document: 'document', link: 'ressource', activity: 'activité' };

export default async function Apprendre({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { settings, actor } = await learner();
  const search = await searchParams;
  const [offerings, inbox, board] = await Promise.all([
    myOfferings(settings, actor), notifications(settings, actor), studentDashboard(settings, actor),
  ]);
  const figures = board.figures;
  const teaching = offerings.filter(item => item.role !== 'learner');
  return (
    <main id="contenu" className="studio">
      <nav aria-label="Fil d’Ariane" className="crumbs"><a href="/espace">Mon espace</a> › <span aria-current="page">Mes cours</span></nav>
      <section className="studio-heading"><p className="eyebrow">Apprendre</p><h1>Mes cours</h1>
        <p>Reprenez où vous en étiez, voyez ce qui vous attend cette semaine et rejoignez vos séances.</p></section>
      <Notice error={search.error} message={search.message} />

      {board.offerings.length > 0 && (
        <ul className="admin-grid figures">
          <li><strong>{figures.courses}</strong><span className="muted">cours en cours</span></li>
          <li><strong>{figures.progress === null ? '—' : figures.progress + ' %'}</strong><span className="muted">de mon parcours terminé</span></li>
          <li><strong>{figures.toDo}</strong><span className="muted">à faire</span></li>
          <li><strong>{figures.late}</strong><span className="muted">en retard</span></li>
          <li><strong>{figures.sessions}</strong><span className="muted">séance(s) à venir</span></li>
        </ul>
      )}

      {board.resume.length > 0 && (
        <Panel title="Reprendre" id="reprendre">
          <ul className="program-grid">
            {board.resume.map(item => (
              <li key={item.offering_id} className="program-card">
                <p className="eyebrow">{item.course} · {item.offering}</p>
                <h3>{item.title}</h3>
                <p className="muted">Prochaine étape — {lessonKind[item.kind] ?? item.kind}</p>
                <a className="action" href={`/apprendre/${item.offering_id}/lecon/${item.lesson_id}`}>Reprendre ici</a>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {(board.late.length > 0 || board.dues.length > 0 || board.toDo.length > 0) && (
        <Panel title="À faire" id="afaire" actions={<a className="secondary" href="/calendrier">Mon calendrier</a>}>
          <ul className="todo">
            {board.late.map(item => (
              <li key={'r' + item.lesson_id}><Badge tone="danger">en retard</Badge>{' '}
                <a href={`/apprendre/${item.offering_id}/lecon/${item.lesson_id}`}>{item.title}</a>
                <span className="muted"> — {item.offering}, échéance du {formatInZone(item.due_at, item.time_zone)}</span></li>
            ))}
            {board.toDo.map(item => (
              <li key={'e' + item.id}><Badge tone="warn">{assessmentKindLabels[item.kind] ?? item.kind}</Badge>{' '}
                <a href="/evaluations">{item.title}</a>
                <span className="muted"> — {item.offering}, à rendre avant le {formatInZone(item.closes_at, item.time_zone)}</span></li>
            ))}
            {board.dues.map(item => (
              <li key={'d' + item.lesson_id}><Badge tone="info">leçon</Badge>{' '}
                <a href={`/apprendre/${item.offering_id}/lecon/${item.lesson_id}`}>{item.title}</a>
                <span className="muted"> — {item.offering}, pour le {formatInZone(item.due_at, item.time_zone)}</span></li>
            ))}
          </ul>
        </Panel>
      )}

      {board.sessions.length > 0 && (
        <Panel title="Mes prochaines séances" id="seances">
          <ul>{board.sessions.map(item => (
            <li key={item.id}><strong>{item.title}</strong> — {item.offering} · {formatInZone(item.starts_at, item.time_zone)}{' '}
              <a className="secondary" href={`/apprendre/${item.offering_id}/salle/${item.id}`}>Entrer dans la salle</a></li>
          ))}</ul>
        </Panel>
      )}

      <Panel title="Mes promotions" id="promotions">
        {offerings.length === 0 ? <p className="card-note">Vous n’êtes inscrit à aucune offre de cours.</p> : (
          <ul className="program-grid">
            {offerings.map(item => (
              <li key={item.id} className="program-card">
                <p className="eyebrow">{roleLabels[item.role]} · {item.label}</p>
                <h3><a href={`/apprendre/${item.id}`}>{item.title}</a></h3>
                {item.role === 'learner' && item.lessons > 0 && (
                  <div className="progress" aria-label={`Progression ${item.progress} sur ${item.lessons}`}>
                    <span className="track"><i style={{ width: `${Math.round(100 * item.progress / item.lessons)}%` }} /></span>
                    {item.progress}/{item.lessons}
                  </div>
                )}
                <p className="muted">{item.next_session ? 'Prochaine séance : ' + formatInZone(item.next_session, item.time_zone) : 'Aucune séance planifiée'}</p>
                {item.state !== 'open' && <Badge tone="muted">offre close</Badge>}
              </li>
            ))}
          </ul>
        )}
        {teaching.length > 0 && <p className="studio-help">Vous enseignez {teaching.length} promotion(s) : suivez-les depuis le <a href="/enseignement">studio enseignant</a>.</p>}
      </Panel>

      {board.marks.length > 0 && (
        <Panel title="Mes dernières notes" id="notes">
          <ul>{board.marks.map(item => (
            <li key={item.attempt_id + item.created_at.toString()}>{item.title} — {item.offering} : <strong>{Number(item.total)}</strong>{' '}
              <a href={`/evaluations/copie?id=${item.attempt_id}`}>voir la copie et le corrigé</a></li>
          ))}</ul>
        </Panel>
      )}

      <Panel title="Notifications" id="notifications">
        {inbox.length === 0 ? <p>Aucune notification.</p> : (
          <ul className="inbox">
            {inbox.map(item => (
              <li key={item.id} className={item.read_at ? 'read' : undefined}>
                <strong>{item.link ? <a href={item.link}>{item.title}</a> : item.title}</strong>
                {item.body && <p>{item.body}</p>}
                <span className="muted">{formatTime(item.created_at)}</span>
                {!item.read_at && <ActionForm inline action={`/api/v1/lms/notifications/${item.id}/read`} back="/apprendre" submit="Marquer comme lue" />}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </main>
  );
}
