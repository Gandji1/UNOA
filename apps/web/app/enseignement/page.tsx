import type { Metadata } from 'next';
import { requestStates, teacherDashboard } from '@/lib/teachers/studio';
import { formatInZone } from '@unoa/domain/time';
import { ActionForm, Badge, Editor, Panel, Table } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export const metadata: Metadata = { title: 'Studio enseignant' };
export const dynamic = 'force-dynamic';

const api = '/api/v1/lms/course-requests/';
const back = '/enseignement';
const versionStates: Record<string, [Key, 'warn' | 'info']> = { draft: ['state.draft', 'warn'], review: ['state.in_validation', 'info'] };
const kindLabels: Record<string, Key> = { quiz: 'assess.kind.test', assignment: 'assess.kind.homework', exam: 'assess.kind.exam' };

export default async function Enseignement({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await teacherDashboard(settings, actor);
  const figures = data.figures;
  const nothing = data.offerings.length === 0 && data.drafts.length === 0 && data.requests.length === 0;
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">Studio enseignant</span></nav>
      <section className="studio-heading"><p className="eyebrow">Enseigner</p><h1>Studio enseignant</h1>
        <p>Vos cours, vos étudiants, les copies à corriger, vos séances en direct et vos propositions de cours, réunis sur une seule page.</p></section>
      <Notice t={t} error={search.error} message={search.message} />

      <ul className="admin-grid figures">
        <li><strong>{figures.offerings}</strong><span className="muted">promotion(s) en cours</span></li>
        <li><strong>{figures.learners}</strong><span className="muted">étudiant(s) suivis</span></li>
        <li><strong>{figures.progress === null ? '—' : figures.progress + ' %'}</strong><span className="muted">progression moyenne</span></li>
        <li><strong>{figures.waiting}</strong><span className="muted">copie(s) à corriger</span></li>
        <li><strong>{figures.sessions}</strong><span className="muted">séance(s) à venir</span></li>
        <li><strong>{figures.drafts}</strong><span className="muted">cours en rédaction</span></li>
      </ul>

      {nothing && <p className="card-note">Vous n’avez pas encore d’enseignement. Proposez un cours à votre département ci-dessous, ou consultez <a href="/enseignement/carriere">votre dossier d’enseignant</a>.</p>}

      {data.grading.length > 0 && (
        <Panel title="À corriger" id="corriger">
          <Table label="Copies en attente" head={['Évaluation', 'Promotion', t('common.nature'), t('common.closing'), 'Copies', '']}>
            {data.grading.map(item => (
              <tr key={item.assessment_id}><td>{item.title}</td><td>{item.offering}</td><td>{t(kindLabels[item.kind]) ?? item.kind}</td>
                <td>{new Date(item.closes_at).toLocaleDateString('fr-FR')}</td><td><Badge tone="warn">{item.waiting}</Badge></td>
                <td><a className="secondary" href={`/evaluations/gestion?offering=${item.offering_id}`}>Corriger</a></td></tr>
            ))}
          </Table>
        </Panel>
      )}

      <Panel title="Mes cours et promotions" id="cours">
        {data.offerings.length === 0 ? <p>Aucune promotion ne vous est confiée.</p> : (
          <Table label="Promotions" head={['Cours', 'Promotion', t('common.period'), t('role.students'), t('common.progress'), '']}>
            {data.offerings.map(item => {
              const expected = item.learners * item.lessons;
              return (
                <tr key={item.id}><td>{item.course}</td><td>{item.label} {item.state === 'closed' && <Badge tone="muted">{t('state.closed_lc')}</Badge>}</td>
                  <td>{item.starts_on} → {item.ends_on}</td><td>{item.learners}</td>
                  <td>{expected ? Math.round(item.done / expected * 100) + ' %' : '—'}</td>
                  <td><a href={`/apprendre/${item.id}`}>{t('common.open')}</a> · <a href={`/enseignement/classe?offering=${item.id}`}>Mes étudiants</a></td></tr>
              );
            })}
          </Table>
        )}
      </Panel>

      <Panel title="Mes cours en rédaction" id="redaction">
        {data.drafts.length === 0 ? <p>Aucun cours en cours de rédaction.</p> : (
          <Table label="Rédaction" head={['Cours', t('common.version'), 'Modules', 'Leçons', t('common.state'), '']}>
            {data.drafts.map(item => (
              <tr key={item.id}><td>{item.code} — {item.title}</td><td>v{item.number}</td><td>{item.modules}</td><td>{item.lessons}</td>
                <td><Badge tone={versionStates[item.state][1]}>{t(versionStates[item.state][0])}</Badge></td>
                <td><a className="secondary" href={`/administration/cours?version=${item.id}`}>Ouvrir le studio</a></td></tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title="Mes séances en direct" id="seances">
        {data.sessions.length === 0 ? <p>Aucune séance programmée. Les séances se planifient depuis la page de la promotion.</p> : (
          <ul>{data.sessions.map(item => (
            <li key={item.id}><strong>{item.title}</strong> — {item.offering} · {formatInZone(item.starts_at, item.time_zone)}
              {item.state === 'live' && <Badge tone="ok">en cours</Badge>} · <a href={`/apprendre/${item.offering_id}/seances/${item.id}`}>Ouvrir la séance</a></li>
          ))}</ul>
        )}
      </Panel>

      {data.obligations.length > 0 && (
        <Panel title="Mes obligations" id="obligations">
          <ul>{data.obligations.map(item => <li key={item.id}>{item.label}{item.course ? ' — ' + item.course : ''} · échéance {item.due_on}</li>)}</ul>
          <p className="studio-help">Marquez-les faites depuis <a href="/enseignement/carriere">votre dossier d’enseignant</a>.</p>
        </Panel>
      )}

      <Panel title="Proposer un cours à mon département" id="proposer">
        <p className="studio-help">Le chef de département examine la proposition. Acceptée, elle crée le cours au catalogue et vous confie aussitôt son premier brouillon dans le studio.</p>
        {data.requests.length > 0 && (
          <Table label="Mes propositions" head={[t('common.code'), t('common.name_of'), 'Composante', t('common.state'), '']}>
            {data.requests.map(item => (
              <tr key={item.id}><td>{item.code}</td><td>{item.title}</td><td>{item.scope}</td>
                <td><Badge tone={item.state === 'accepted' ? 'ok' : item.state === 'submitted' ? 'info' : 'muted'}>{requestStates[item.state]}</Badge>
                  {item.decision_note && <span className="muted"> — {item.decision_note}</span>}</td>
                <td>{item.state === 'submitted' && <ActionForm inline action={api + 'withdraw-request'} back={back} hidden={{ requestId: item.id }} submit={t('common.remove')} />}
                  {item.state === 'accepted' && item.course_id && <a className="secondary" href={`/administration/cours?course=${item.course_id}`}>Rédiger</a>}</td></tr>
            ))}
          </Table>
        )}
        {data.scopes.length === 0 ? <p className="muted">Aucune composante ne vous permet de proposer un cours.</p> : (
          <Editor summary="Nouvelle proposition de cours">
            <ActionForm action={api + 'propose'} back={back} submit="Envoyer la proposition">
              <label>Composante<select name="scopeId">{data.scopes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
              <label>Code du cours<input name="code" required maxLength={32} placeholder="IA201" /></label>
              <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} /></label>
              <label className="studio-wide">Présentation<textarea name="summary" required rows={3} maxLength={4000} /></label>
              <label className="studio-wide">Objectifs pédagogiques<textarea name="objectives" required rows={3} maxLength={4000} /></label>
              <label className="studio-wide">Public visé<input name="audience" maxLength={1000} /></label>
              <label>Volume horaire<input name="expectedHours" type="number" min={1} step="0.5" /></label>
              <label>{t('common.language')}<input name="language" maxLength={6} defaultValue="fr" /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title="Mes publications" id="publications">
        {data.publications ? <p style={{ whiteSpace: 'pre-wrap' }}>{data.publications}</p> : <p>Aucune publication enregistrée.</p>}
        <p className="studio-help">Les publications se saisissent dans <a href="/enseignement/carriere">votre dossier d’enseignant</a>.</p>
      </Panel>

      <p className="studio-help">Candidatures, contrats, affectations et profil : <a href="/enseignement/carriere">dossier d’enseignant</a>.
        Médiathèque et rédaction : <a href="/administration/cours">studio pédagogique</a>. Évaluations : <a href="/evaluations/gestion">gestion des évaluations</a>.</p>
    </main>
  );
}
