import type { Metadata } from 'next';
import { scopeIdFormat } from '@/lib/iam/settings';
import { allowanceLabels, finContexts, finOverview, holdEffects, kindLabels, major, money, overdue, paymentStates, recurrenceLabels } from '@/lib/finance/store';
import { ActionForm, Badge, Editor, Panel, Table } from '../forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';
import type { Key } from '@unoa/domain/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('fin.title') };
}
export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;
const field = (value: Search[string]) => typeof value === 'string' ? value : '';
const path = '/administration/finances';
const api = '/api/v1/fin/';
const ruleStates: Record<string, [Key, 'warn' | 'ok' | 'muted']> = { draft: ['state.to_approve', 'warn'], published: ['state.in_force', 'ok'], retired: ['state.withdrawn_m', 'muted'] };
const refundStates: Record<string, Key> = { requested: 'state.to_approve', rejected: 'state.refused_m', sent: 'finance.sent_to_provider', succeeded: 'state.done_m', failed: 'state.failed_m' };
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export default async function FinancesAdmin({ searchParams }: { searchParams: Promise<Search> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const notice = <Notice t={t} error={field(search.error)} message={field(search.message)} />;
  const scopeId = field(search.scope);
  const data = scopeIdFormat.test(scopeId) ? await finOverview(settings, actor, scopeId).catch(refusedAs(null)) : null;
  const crumbs = <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/administration">{t('common.administration')}</a> › {data ? <><a href={path}>{t('fin.title')}</a> › <span aria-current="page">{data.scope.label}</span></> : <span aria-current="page">{t('fin.title')}</span>}</nav>;
  if (!data) {
    const scopes = await finContexts(settings, actor);
    return (
      <main id="contenu" className="studio">{crumbs}
        <section className="studio-heading"><p className="eyebrow">{t('common.administration')}</p><h1>{t('fin.title')}</h1><p>{t('fin.pick_scope')}</p></section>
        {notice}
        {scopes.length === 0 ? <p className="card-note">{t('empty.no_scope_reachable')}</p> : <ul className="program-grid">{scopes.map(item => <li key={item.id} className="program-card"><h2><a href={`${path}?scope=${item.id}`}>{item.label}</a></h2></li>)}</ul>}
      </main>
    );
  }
  const back = `${path}?scope=${data.scope.id}`;
  const can = data.rights;
  const rules = data.rules as Row[];
  const published = rules.filter(rule => rule.state === 'published');
  const unmatched = (data.lines as Row[]).filter(line => !line.matched_payment_id);
  const toReconcile = (data.payments as Row[]).filter(payment => ['confirmed', 'refunded'].includes(payment.state) && !payment.reconciled);
  return (
    <main id="contenu" className="studio">{crumbs}
      <section className="studio-heading"><p className="eyebrow">{t('fin.title')}</p><h1>Finances — {data.scope.label}</h1>
        <p>{t('fin.lead')}</p></section>
      {notice}

      <Panel title={t('fin.prices')} id="tarifs">
        {rules.length === 0 ? <p>{t('fin.no_price')}</p> : (
          <Table label={t('fin.prices')} head={[t('fin.price'), t('common.reach'), t('common.amount'), t('fin.instalments'), t('common.validity'), t('common.state'), '']}>
            {rules.map(rule => <tr key={rule.id}><td>{rule.label}<br /><span className="muted">{t(kindLabels[rule.kind])} · {t(recurrenceLabels[rule.recurrence])}{rule.profile ? ` · profil ${rule.profile}` : ''}{rule.academic_year ? ` · ${rule.academic_year}` : ''}</span></td>
              <td>{rule.scope_label}</td><td>{money(rule.amount_minor, rule.currency)}</td><td>{rule.instalments} × tous les {rule.interval_days} j</td>
              <td>{rule.effective_from}{rule.effective_until ? ` → ${rule.effective_until}` : ''}</td><td><Badge tone={ruleStates[rule.state][1]}>{t(ruleStates[rule.state][0])}</Badge></td>
              <td>{can.approve && rule.state === 'draft' && rule.author_id !== actor && <ActionForm inline action={api + 'publish-rule'} back={back} hidden={{ ruleId: rule.id }} submit={t('act.approve')} />}
                {can.approve && rule.state === 'published' && <ActionForm inline action={api + 'retire-rule'} back={back} hidden={{ ruleId: rule.id }} submit={t('common.remove')} />}</td></tr>)}
          </Table>
        )}
        {can.tariff && (
          <Editor summary={t('fin.new_price')}>
            <ActionForm action={api + 'rules'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('fin.save_price')}>
              <label>{t('common.label')}<input name="label" required maxLength={160} /></label>
              <label>{t('common.nature')}<select name="kind">{Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
              <label>{t('fin.recurrence')}<select name="recurrence">{Object.entries(recurrenceLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
              <label>{t('common.amount')}<input name="amount" required inputMode="decimal" /></label>
              <label>{t('fin.currency_iso')}<input name="currency" required maxLength={3} pattern="[A-Za-z]{3}" /></label>
              <label>{t('fin.program_optional')}<select name="programVersionId"><option value="">{t('common.all_f')}</option>{data.versions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
              <label>{t('fin.year_optional')}<input name="academicYear" placeholder={t('fin.year_hint')} /></label>
              <label>{t('fin.profile_optional')}<input name="profile" maxLength={60} /></label>
              <label>{t('fin.instalment_count')}<input name="instalments" inputMode="numeric" defaultValue="1" /></label>
              <label>{t('fin.instalment_days')}<input name="intervalDays" inputMode="numeric" defaultValue="30" /></label>
              <label>{t('common.effective_from')}<input type="date" name="effectiveFrom" required /></label>
              <label>{t('fin.valid_until_optional')}<input type="date" name="effectiveUntil" /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      <Panel title={t('fin.hold_rules')} id="retenues">
        <p className="studio-help">{t('fin.hold_help')}</p>
        {(data.holds as Row[]).length === 0 ? <p>{t('fin.no_rule')}</p> : <ul>{(data.holds as Row[]).map(hold => <li key={hold.id}>{hold.label} — {t(holdEffects[hold.effect])}{t('fin.hold_threshold', { days: hold.min_overdue_days, amount: money(hold.min_amount_minor, hold.currency) })} · {hold.legal_basis}{' '}
          <Badge tone={ruleStates[hold.state][1]}>{t(ruleStates[hold.state][0])}</Badge>
          {can.approve && hold.state === 'draft' && hold.author_id !== actor && <ActionForm inline action={api + 'publish-hold'} back={back} hidden={{ ruleId: hold.id }} submit={t('act.approve')} />}
          {can.approve && hold.state === 'published' && <ActionForm inline action={api + 'retire-hold'} back={back} hidden={{ ruleId: hold.id }} submit={t('common.remove')} />}</li>)}</ul>}
        {can.tariff && (
          <Editor summary={t('fin.new_hold_rule')}>
            <ActionForm action={api + 'holds'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('fin.save_rule')}>
              <label>{t('common.label')}<input name="label" required maxLength={160} /></label>
              <label>{t('fin.effect')}<select name="effect">{Object.entries(holdEffects).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
              <label>{t('fin.min_overdue_days')}<input name="minOverdueDays" required inputMode="numeric" /></label>
              <label>{t('fin.min_overdue_amount')}<input name="minAmount" required inputMode="decimal" /></label>
              <label>{t('common.currency_code')}<input name="currency" required maxLength={3} /></label>
              <label className="studio-wide">{t('fin.legal_basis')}<textarea name="legalBasis" required maxLength={1000} /></label>
            </ActionForm>
          </Editor>
        )}
      </Panel>

      {can.invoice && data.scope.institution && published.length > 0 && (
        <Panel title={t('act.invoice')} id="facturer">
          <ActionForm action={api + 'invoices'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('fin.issue_invoice')}>
            <label>{t('fin.payer')}<select name="accountId">{data.payers.map(item => <option key={item.id} value={item.id}>{item.name ?? item.id.slice(0, 8)}{item.matricule ? ` · ${item.matricule}` : ''}</option>)}</select></label>
            <label>{t('fin.price')}<select name="priceRuleId">{published.map(rule => <option key={rule.id} value={rule.id}>{rule.label} — {money(rule.amount_minor, rule.currency)}</option>)}</select></label>
            <label>{t('common.quantity')}<input name="quantity" inputMode="numeric" defaultValue="1" /></label>
            <label>{t('fin.period_optional')}<input name="billingPeriod" maxLength={40} /></label>
            <label>{t('fin.payer_profile_optional')}<input name="profile" maxLength={60} /></label>
            <label>{t('fin.first_instalment')}<input type="date" name="firstDueOn" required /></label>
          </ActionForm>
          <Editor summary={t('fin.invoice_cohort')}>
            <ActionForm action={api + 'bill-cohort'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('fin.invoice_cohort_submit')}>
              <label>{t('fin.cohort')}<select name="cohortId">{data.cohorts.map(item => <option key={item.id} value={item.id}>{item.label} · {item.academic_year}</option>)}</select></label>
              <label>{t('fin.price')}<select name="priceRuleId">{published.map(rule => <option key={rule.id} value={rule.id}>{rule.label}</option>)}</select></label>
              <label>{t('fin.period')}<input name="billingPeriod" required maxLength={40} /></label>
              <label>{t('fin.first_instalment')}<input type="date" name="firstDueOn" required /></label>
            </ActionForm>
          </Editor>
        </Panel>
      )}

      <Panel title={t('fin.invoices_credits')} id="factures">
        {data.invoices.length === 0 ? <p>{t('empty.no_invoice')}</p> : (
          <Table label={t('fin.invoices')} head={[t('common.number'), t('fin.payer'), t('common.amount'), t('fin.remaining'), t('fin.overdue'), '']}>
            {data.invoices.map(invoice => {
              const late = invoice.kind === 'invoice' ? overdue(invoice) : null;
              return (
                <tr key={invoice.id}><td>{invoice.number}<br /><span className="muted">{invoice.kind === 'credit_note' ? t('fin.credit_note') : t('fin.invoice_label')} · {moment(invoice.issued_at)}</span></td>
                  <td>{invoice.payer}</td><td>{money(invoice.total_minor, invoice.currency)}</td><td>{invoice.kind === 'invoice' ? money(invoice.remaining, invoice.currency) : '—'}</td>
                  <td>{late?.amount ? `${money(late.amount, invoice.currency)} depuis ${late.days} j` : '—'}</td>
                  <td>{can.invoice && invoice.kind === 'invoice' && <>
                    <Editor summary={t('fin.credit_note')}>
                      <ActionForm action={api + 'credit-notes'} back={back} hidden={{ invoiceId: invoice.id }} submit={t('fin.issue_credit')}>
                        <label>{t('common.amount')}<input name="amount" required inputMode="decimal" /></label>
                        <label className="studio-wide">{t('common.reason')}<input name="reason" required maxLength={1000} /></label>
                      </ActionForm>
                    </Editor>
                    <Editor summary={t('fin.allowance_editor')}>
                      <ActionForm action={api + 'allowances'} back={back} hidden={{ invoiceId: invoice.id }} submit={t('act.propose')}>
                        <label>{t('common.nature')}<select name="kind">{Object.entries(allowanceLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
                        <label>{t('common.label')}<input name="label" required maxLength={160} /></label>
                        <label>{t('fin.funder')}<input name="funder" maxLength={200} /></label>
                        <label>{t('fin.base')}<select name="basis"><option value="amount">{t('common.amount')}</option><option value="percent">{t('fin.percentage')}</option></select></label>
                        <label>{t('common.value')}<input name="value" required inputMode="decimal" /></label>
                      </ActionForm>
                    </Editor>
                  </>}</td></tr>
              );
            })}
          </Table>
        )}
      </Panel>

      <Panel title={t('fin.allowances_panel')} id="remises">
        {(data.allowances as Row[]).length === 0 ? <p>{t('fin.no_proposal')}</p> : (
          <Table label={t('fin.allowances')} head={[t('fin.invoice_label'), t('fin.payer'), t('common.nature'), t('common.amount'), t('common.state'), '']}>
            {(data.allowances as Row[]).map(item => <tr key={item.id}><td>{item.number}</td><td>{item.payer}</td><td>{t(allowanceLabels[item.kind])} — {item.label}{item.funder ? ` (${item.funder})` : ''}</td>
              <td>{money(item.amount_minor, item.currency)}</td><td>{item.state === 'proposed' ? t('state.to_approve') : item.state === 'approved' ? t('state.approved_f') : t('state.refused_f')}</td>
              <td>{can.approve && item.state === 'proposed' && item.proposed_by !== actor && <div className="studio-actions">
                <ActionForm inline action={api + 'decide-allowance'} back={back} hidden={{ allowanceId: item.id, decision: 'approved' }} submit={t('act.approve')} />
                <ActionForm inline action={api + 'decide-allowance'} back={back} hidden={{ allowanceId: item.id, decision: 'rejected' }} submit={t('act.refuse')} /></div>}</td></tr>)}
          </Table>
        )}
      </Panel>

      <Panel title={t('fin.payments')} id="paiements">
        {(data.payments as Row[]).length === 0 ? <p>{t('empty.no_payment')}</p> : (
          <Table label={t('fin.payments')} head={[t('common.date'), t('fin.payer'), t('fin.invoice_label'), t('common.amount'), t('common.state'), t('fin.receipt'), '']}>
            {(data.payments as Row[]).map(item => <tr key={item.id}><td>{moment(item.created_at)}</td><td>{item.payer}</td><td>{item.number}</td><td>{money(item.amount_minor, item.currency)}</td>
              <td>{t(paymentStates[item.state])}{item.failure ? ` (${item.failure})` : ''}{item.reconciled && <> <Badge tone="ok">{t('fin.reconciled_lc')}</Badge></>}<br /><span className="muted">{item.provider} · {item.provider_ref}</span></td>
              <td>{item.receipt_id ? <a href={`/documents/acte?nature=recu&id=${item.receipt_id}`}>{item.receipt}</a> : '—'}</td>
              <td>{can.invoice && item.state === 'confirmed' && Number(item.refund_engaged) < Number(item.amount_minor) && (
                <Editor summary={t('fin.refund')}>
                  <ActionForm action={api + 'refunds'} back={back} hidden={{ paymentId: item.id }} submit={t('fin.request')}>
                    <label>{t('common.amount')}<input name="amount" required inputMode="decimal" defaultValue={major(Number(item.amount_minor) - Number(item.refund_engaged), item.currency)} /></label>
                    <label className="studio-wide">{t('fin.refund_reason')}<input name="reason" required maxLength={1000} /></label>
                  </ActionForm>
                </Editor>
              )}{can.approve && data.provider === 'sandbox' && item.provider === 'sandbox' && item.state === 'confirmed' && (
                <ActionForm inline action={api + 'sandbox'} back={back} hidden={{ ref: item.provider_ref, outcome: 'chargeback' }} submit={t('fin.simulate_chargeback')} />
              )}</td></tr>)}
          </Table>
        )}
      </Panel>

      <Panel title={t('fin.refunds')} id="remboursements">
        {(data.refunds as Row[]).length === 0 ? <p>{t('fin.no_refund')}</p> : (
          <Table label={t('fin.refunds')} head={[t('fin.payer'), t('fin.payment'), t('common.amount'), t('common.reason'), t('common.state'), '']}>
            {(data.refunds as Row[]).map(item => <tr key={item.id}><td>{item.payer}</td><td>{item.payment_ref}</td><td>{money(item.amount_minor, item.currency)}</td><td>{item.reason}</td>
              <td>{t(refundStates[item.state])}{item.failure ? ` (${item.failure})` : ''}</td>
              <td>{can.approve && item.state === 'requested' && item.requested_by !== actor && <div className="studio-actions">
                <ActionForm inline action={api + 'decide-refund'} back={back} hidden={{ refundId: item.id, decision: 'approved' }} submit={t('fin.approve_send')} />
                <ActionForm inline action={api + 'decide-refund'} back={back} hidden={{ refundId: item.id, decision: 'rejected' }} submit={t('act.refuse')} /></div>}
                {can.approve && item.state === 'sent' && data.provider === 'sandbox' && <div className="studio-actions">
                  <ActionForm inline action={api + 'sandbox'} back={back} hidden={{ refundId: item.id, outcome: 'succeeded' }} submit={t('fin.sandbox_done')} />
                  <ActionForm inline action={api + 'sandbox'} back={back} hidden={{ refundId: item.id, outcome: 'failed' }} submit={t('fin.sandbox_failed')} /></div>}</td></tr>)}
          </Table>
        )}
      </Panel>

      <Panel title={t('fin.reconciliation')} id="rapprochement">
        {can.reconcile && data.scope.institution && (
          <Editor summary={t('fin.import_statement')}>
            <ActionForm action={api + 'bank-import'} back={back} hidden={{ scopeId: data.scope.id }} submit={t('fin.import_reconcile')}>
              <label>{t('fin.statement')}<input name="statementLabel" required maxLength={120} /></label>
              <label className="studio-wide">{t('fin.statement_syntax')}<textarea name="lines" required rows={5} /></label>
            </ActionForm>
          </Editor>
        )}
        <h3>{t('fin.differences')}</h3>
        <p>{t('fin.differences_count', { lines: unmatched.length, payments: toReconcile.length })}</p>
        {unmatched.length > 0 && (
          <Table label={t('fin.unreconciled')} head={[t('common.date'), t('common.amount'), t('common.reference'), t('fin.statement'), '']}>
            {unmatched.map(line => <tr key={line.id}><td>{line.booked_on}</td><td>{money(line.amount_minor, line.currency)}</td><td>{line.reference}</td><td>{line.statement_label}</td>
              <td>{can.reconcile && toReconcile.length > 0 && (
                <ActionForm inline action={api + 'bank-match'} back={back} hidden={{ lineId: line.id }} submit={t('fin.reconcile_label')}>
                  <label>{t('fin.payment')}<select name="paymentId">{toReconcile.map(payment => <option key={payment.id} value={payment.id}>{payment.provider_ref} — {money(payment.amount_minor, payment.currency)}</option>)}</select></label>
                  <label>{t('fin.difference_reason')}<input name="note" maxLength={500} /></label>
                </ActionForm>
              )}</td></tr>)}
          </Table>
        )}
      </Panel>

      <Panel title={t('fin.balances_exports')} id="soldes" actions={can.export ? <div className="studio-actions">
        <a className="secondary" href={`${api}export?scopeId=${data.scope.id}&kind=journal`}>{t('fin.journal_csv')}</a>
        <a className="secondary" href={`${api}export?scopeId=${data.scope.id}&kind=balances`}>{t('fin.balances_csv')}</a></div> : undefined}>
        {data.balances.length === 0 ? <p>{t('fin.no_entry')}</p> : (
          <Table label={t('fin.balances')} head={[t('fin.payer'), t('common.balance')]}>
            {data.balances.map(item => <tr key={item.account_id + item.currency}><td>{item.payer}</td><td>{Number(item.balance) >= 0 ? money(item.balance, item.currency) : t('fin.overpaid', { amount: money(-Number(item.balance), item.currency) })}</td></tr>)}
          </Table>
        )}
      </Panel>

      {data.events.length > 0 && (
        <Panel title={t('fin.provider_notices')} id="evenements">
          <Table label={t('fin.provider_events')} head={[t('fin.received_on'), t('fin.provider'), t('common.type'), t('fin.signature'), t('fin.handling')]}>
            {(data.events as Row[]).map((item, index) => <tr key={index}><td>{moment(item.received_at)}</td><td>{item.provider}</td><td>{item.type ?? '—'}</td>
              <td>{item.signature_valid ? 'valide' : <Badge tone="danger">invalide</Badge>}</td><td>{item.outcome}</td></tr>)}
          </Table>
        </Panel>
      )}
    </main>
  );
}
