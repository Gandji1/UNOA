import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, iamSettings } from '@/lib/iam/settings';
import { database, sessionAccount } from '@/lib/iam/sessions';
import { wizardData, wizardKinds, type WizardKind } from '@/lib/iam/wizard';
import { ActionForm, Hidden } from '../forms';
import { handoffs } from '@/lib/iam/handoff';
import { allowedCreations } from '@/lib/iam/navigation';
import { HandoffPanel } from '../handoff';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('common.create') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/creer';
const code = async (label: string) => {
  const { t } = await speak();
  return <label>{t('creer.short_code')}<input name="code" required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,31}" placeholder={t('wiz.code_example')} />
  <span className="studio-help">{label}</span></label>;
};

async function ParentPicker({ kind, items, chosen, label }: { kind: string; items: { id: string; path: string }[]; chosen?: string; label: string }) {
  const { t } = await speak();
  return (
    <form method="get" action={path} className="studio-inline">
      <input type="hidden" name="quoi" value={kind} />
      <label>{label}<select name="dans" defaultValue={chosen ?? ''} required>
        <option value="" disabled>{t('creer.choose_ellipsis')}</option>{items.map(item => <option key={item.id} value={item.id}>{item.path}</option>)}</select></label>
      <button className="secondary" type="submit">{t('creer.choose')}</button>
    </form>
  );
}

// What logically follows each creation in the hierarchy.
const nextSteps: Record<string, [Key, string][]> = {
  pays: [['creer.appoint_country_admin', '?quoi=responsable'], ['creer.another_country', '?quoi=pays']],
  etablissement: [['creer.appoint_institution_admin', '?quoi=responsable'], ['creer.campus', '?quoi=campus']],
  campus: [['creer.appoint_lead', '?quoi=responsable']],
  faculte: [['creer.department', '?quoi=departement'], ['creer.appoint_dean', '?quoi=responsable']],
  departement: [['creer.appoint_head', '?quoi=responsable'], ['creer.stream', '?quoi=filiere']],
  filiere: [['creer.program', '?quoi=formation'], ['creer.specialty', '?quoi=filiere']],
  formation: [['creer.subjects', '?quoi=matiere'], ['creer.curriculum', '/administration/catalogue']],
  matiere: [['creer.write_course', '/administration/cours'], ['creer.appoint_teacher', '?quoi=responsable']],
  responsable: [],
};

export default async function Creer({ searchParams }: { searchParams: Promise<Search> }) {
  const { t } = await speak();
  const settings = iamSettings();
  if (!settings) redirect('/connexion');
  const actor = await sessionAccount(settings, (await cookies()).get(cookieName(settings, 'session'))?.value).catch(() => null);
  if (!actor) redirect('/connexion');
  const search = await searchParams;
  const kind = wizardKinds.find(item => item.kind === field(search.quoi))?.kind as WizardKind | undefined;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const { rows: [root] } = await database(settings).query<{ id: string; define: boolean }>(
    "SELECT id, unoa.has_scope_permission($1, 'territory.define', id) AND unoa.has_scope_permission($1, 'catalog.define', id) AS define FROM unoa.scope WHERE parent_id IS NULL", [actor]);

  if (!kind) {
    const allowed = new Set((await allowedCreations(actor)).map(item => item.kind));
    return (
      <main id="contenu" className="studio">
        <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <span aria-current="page">{t('common.create')}</span></nav>
        <section className="studio-heading"><p className="eyebrow">{t('creer.eyebrow')}</p><h1>{t('creer.heading')}</h1>
          <p>{t('creer.lead')}</p></section>
        {notice}
        {root?.define && (
          <section className="studio-panel" aria-labelledby="types">
            <h2 id="types">{t('creer.before')}</h2>
            <p>{t('creer.before_help')}</p>
            <ActionForm inline action="/api/v1/setup/standard-types" back={path} submit={t('creer.create_usual_types')} />
          </section>
        )}
        <ul className="admin-grid">
          {wizardKinds.filter(item => allowed.has(item.kind)).map(item => <li key={item.kind}><a href={`${path}?quoi=${item.kind}`}><strong>{t(item.title)}</strong>
            <span className="muted">{t(item.help)}</span><span className="muted"> · {t(item.who)}</span></a></li>)}
        </ul>
      </main>
    );
  }

  const meta = wizardKinds.find(item => item.kind === kind)!;
  const data = await wizardData(settings, actor, kind, field(search.dans) || undefined);
  const back = `${path}?quoi=${kind}${data.chosen ? '&dans=' + data.chosen.id : ''}`;
  const empty = (text: string) => <p className="card-note">{text}</p>;
  let body: ReactNode = null;

  if ('types' in data) {
    const labels: Record<string, string> = { pays: t('creer.inside'), etablissement: t('scope.level.territory'), campus: t('scope.level.institution'), faculte: t('scope.level.institution'), departement: t('creer.faculty') };
    body = data.parents.length === 0 ? empty(t('creer.no_place')) : <>
      <ParentPicker kind={kind} items={data.parents} chosen={data.chosen?.id} label={labels[kind]} />
      {data.chosen && (data.types.length === 0 ? empty(t('creer.no_kind_here')) : (
        ['pays', 'etablissement', 'campus'].includes(kind) ? (
          <ActionForm action="/api/v1/territories/scopes" back={back} hidden={{ scopeId: data.chosen.id, parentId: data.chosen.id }} submit={t(meta.title)}>
            <label>{t('common.type')}<select name="typeCode">{data.types.map(type => <option key={type.code} value={type.code}>{type.label}</option>)}</select></label>
            <label className="studio-wide">{t('common.name')}<input name="label" required maxLength={200} /></label>
            <label>{t('common.time_zone')}<input name="timeZone" maxLength={60} placeholder={t('creer.hint_time_zone')} /></label>
            <label>{t('creer.currency_iso')}<input name="currency" maxLength={3} pattern="[A-Z]{3}" /></label>
            <label>{t('creer.language_format')}<input name="locale" maxLength={20} placeholder={t('creer.hint_locale')} /></label>
          </ActionForm>
        ) : (
          <ActionForm action="/api/v1/org/units" back={back} hidden={{ parentId: data.chosen.id, public: 'true' }} submit={t(meta.title)}
            >
            <label>{t('common.type')}<select name="typeCode">{data.types.map(type => <option key={type.code} value={type.code}>{type.label}</option>)}</select></label>
            <label className="studio-wide">{t('common.name')}<input name="label" required maxLength={200} placeholder={kind === 'faculte' ? t('creer.example_faculty') : t('creer.example_department')} /></label>
            {code(t('creer.unique_in_institution'))}
            <label className="studio-wide">{t('creer.mission_optional')}<textarea name="mission" maxLength={2000} /></label>
          </ActionForm>
        )))}
      {data.mine.length > 0 && <p className="muted">{t('creer.awaiting_validation')} {data.mine.map(item => item.label).join(', ')}.</p>}
      {data.pending.length > 0 && (
        <section className="studio-panel" aria-labelledby="valider"><h2 id="valider">{t('creer.you_validate')}</h2>
          <ul>{data.pending.map(item => <li key={item.id}>{t('wiz.pending_item', { type: item.type_label, label: item.label, parent: item.parent_label })}{' '}
            <ActionForm inline action={`/api/v1/org/units/${item.id}/decide`} back={back} hidden={{ decision: 'approve' }} submit={t('act.validate')} />
            <ActionForm inline action={`/api/v1/org/units/${item.id}/decide`} back={back} hidden={{ decision: 'reject' }} submit={t('act.refuse')}>
              <input name="note" required maxLength={500} placeholder={t('common.reason')} aria-label={t('creer.refusal_reason')} /></ActionForm></li>)}</ul>
        </section>
      )}
    </>;
  } else if ('owners' in data) {
    body = data.owners.length === 0 ? empty(t('creer.no_unit')) : <>
      <ParentPicker kind={kind} items={data.owners} chosen={data.chosen?.id} label={t('creer.attached_to')} />
      {data.chosen && kind === 'filiere' && (data.fieldTypes.length === 0 ? empty(t('creer.no_stream_kind')) : (
        <ActionForm action="/api/v1/catalog/fields" back={back} hidden={{ scopeId: data.chosen.id }} submit={t('common.create')}>
          <label>{t('common.type')}<select name="typeCode">{data.fieldTypes.map(type => <option key={type.code} value={type.code}>{type.label}{type.root_allowed ? '' : t('wiz.in_parents', { parents: type.parents.join(', ') })}</option>)}</select></label>
          <label>{t('creer.within')}<select name="parentId"><option value="">—</option>{data.fields.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <label className="studio-wide">{t('common.name')}<input name="label" required maxLength={200} placeholder={t('wiz.name_example')} /></label>
          {code(t('creer.unique_in_institution'))}
        </ActionForm>
      ))}
      {data.chosen && kind === 'formation' && (data.programKinds.length === 0 ? empty(t('creer.no_program_kind')) : (
        <ActionForm action="/api/v1/catalog/programs" back={back} hidden={{ scopeId: data.chosen.id, languages: 'fr' }} submit={t('creer.create_program')}
          confirm={t('creer.program_next')}>
          <label>{t('common.nature')}<select name="kindCode">{data.programKinds.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}</select></label>
          <label>{t('creer.stream_or_specialty')}<select name="fieldId"><option value="">—</option>{data.fields.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} placeholder={t('creer.example_program')} /></label>
          {code('ex. L-INFO')}
          <label>{t('common.organisation')}<input name="organisation" required maxLength={120} placeholder={t('creer.hint_organisation')} /></label>
          <label>{t('common.duration')}<input name="duration" required maxLength={120} defaultValue="6 semestres" /></label>
          <label>{t('common.modality')}<input name="deliveryMode" required maxLength={120} placeholder={t('creer.hint_modality')} /></label>
          <label>{t('creer.credit_unit')}<input name="creditUnit" required maxLength={60} placeholder={t('creer.hint_credit_unit')} /></label>
          <label>{t('creer.credits_expected')}<input name="expectedCredits" type="number" min={1} defaultValue={180} /></label>
        </ActionForm>
      ))}
      {data.chosen && kind === 'matiere' && (
        <ActionForm action="/api/v1/catalog/courses" back={back} hidden={{ scopeId: data.chosen.id }} submit={t('creer.create_subject')}
          confirm={t('creer.subject_next')}>
          <label className="studio-wide">{t('common.name_of')}<input name="title" required maxLength={200} placeholder="ex. Algorithmique" /></label>
          {code('ex. ALGO1')}
        </ActionForm>
      )}
    </>;
  } else {
    body = data.scopes.length === 0 ? empty(t('creer.cannot_appoint')) : <>
      <ParentPicker kind={kind} items={data.scopes} chosen={data.chosen?.id} label={t('creer.on')} />
      {data.chosen && (data.roles.length === 0 ? empty(t('creer.no_role_here')) : (
        <form method="post" action="/api/v1/iam/invitations" className="studio-form">
          <Hidden values={{ scopeId: data.chosen.id, includeDescendants: 'true', validDays: '7', reason: t('creer.appointment_from_wizard') }} />
          <label className="studio-wide">{t('common.role')}<select name="role">{data.roles.map(role => <option key={role.code} value={role.code}>{role.label ?? role.code}</option>)}</select></label>
          <label>{t('common.full_name')}<input name="displayName" required maxLength={200} /></label>
          <label>{t('acces.email_optional')}<input name="email" type="email" maxLength={254} /></label>
          <p className="studio-wide studio-help">{t('creer.invite_help')}</p>
          <div className="studio-wide"><button className="action" type="submit">{t('acces.create_invite')}</button></div>
        </form>
      ))}
    </>;
  }

  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › <a href={path}>{t('common.create')}</a> › <span aria-current="page">{t(meta.title)}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('wiz.assistant')} · {t(meta.who)}</p><h1>{t(meta.title)}</h1><p>{t(meta.help)}</p></section>
      {notice}
      {field(search.message) === 'saved' && nextSteps[kind].length > 0 && (
        <section className="studio-panel" aria-labelledby="suite"><h2 id="suite">{t('creer.done_next')}</h2>
          <p className="studio-actions">{nextSteps[kind].map(([label, href]) => <a key={label} className="action" href={href.startsWith('?') ? path + href : href}>{t(label)}</a>)}</p></section>
      )}
      {field(search.message) === 'saved' && <HandoffPanel items={(await handoffs(settings, actor)).slice(0, 3)} tasks={[]} />}
      {body}
      <p><a href={path}>{t('creer.other_creations')}</a></p>
    </main>
  );
}
