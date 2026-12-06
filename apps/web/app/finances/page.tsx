import type { Metadata } from 'next';
import { randomUUID } from 'node:crypto';
import { allowanceLabels, holdEffects, major, money, myFinances, overdue, paymentStates } from '@/lib/finance/store';
import { Hidden, Panel, Table, Badge } from '../administration/forms';
import { learner } from '../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('mfin.title') };
}
export const dynamic = 'force-dynamic';

export default async function Finances({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { moment, t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const data = await myFinances(settings, actor);
  const invoices = data.invoices.filter(item => item.kind === 'invoice');
  return (
    <main id="contenu" className="studio">
      <nav aria-label={t('common.breadcrumb')} className="crumbs"><a href="/espace">{t('nav.my_space')}</a> › <span aria-current="page">{t('mfin.title')}</span></nav>
      <section className="studio-heading"><p className="eyebrow">{t('fin.title')}</p><h1>{t('mfin.title')}</h1>
        <p>{t('mfin.lead')}</p></section>
      <Notice t={t} error={search.error} message={search.message} />
      <section className="facts">{data.balances.length === 0 ? <div><span>{t('common.balance')}</span><strong>{t('mfin.no_invoice')}</strong></div> : data.balances.map(item => (
        <div key={item.institution_id + item.currency}><span>{item.institution}</span><strong>{Number(item.balance) >= 0 ? t('mfin.remaining_due', { amount: money(item.balance, item.currency) }) : t('mfin.overpaid', { amount: money(-Number(item.balance), item.currency) })}</strong></div>
      ))}</section>
      {data.holds.length > 0 && <p className="studio-notice" role="alert">{data.holds.map(hold => t('mfin.hold_line', { label: hold.label, effect: t(holdEffects[hold.effect]), basis: hold.legal_basis })).join(' · ')}</p>}
      <Panel title={t('fin.invoices')} id="factures">
        {invoices.length === 0 ? <p>{t('empty.no_invoice')}</p> : invoices.map(invoice => {
          const late = overdue(invoice);
          const credits = data.invoices.filter(item => item.credit_of === invoice.id);
          const allowances = data.allowances.filter(item => item.invoice_id === invoice.id);
          return (
            <section key={invoice.id} className="studio-panel">
              <h3>{invoice.number} — {money(invoice.total_minor, invoice.currency)} {Number(invoice.remaining) <= 0 ? <Badge tone="ok">{t('mfin.settled_f')}</Badge> : late.amount > 0 ? <Badge tone="danger">{t('mfin.late')}</Badge> : <Badge tone="warn">{t('mfin.to_pay')}</Badge>}</h3>
              <p className="muted">{t('mfin.invoice_line', { institution: invoice.institution, at: moment(invoice.issued_at), period: invoice.billing_period ? t('mfin.period_suffix', { period: invoice.billing_period }) : '', remaining: money(Math.max(0, Number(invoice.remaining)), invoice.currency) })}</p>
              <ul>{invoice.lines.map((line, index) => <li key={index}>{t('mfin.line_item', { label: line.label, quantity: line.quantity, amount: money(line.amount_minor, invoice.currency) })}</li>)}</ul>
              {credits.map(item => <p key={item.id} className="muted">{t('mfin.credit_note', { number: item.number, amount: money(item.total_minor, item.currency) })}</p>)}
              {allowances.map((item, index) => <p key={index} className="muted">{t('mfin.allowance_line', { kind: t(allowanceLabels[item.kind]), label: item.label, amount: money(item.amount_minor, invoice.currency) })}</p>)}
              <Table label={t('mfin.schedule_prefix') + invoice.number} head={[t('common.deadline'), t('common.amount')]}>
                {invoice.instalments.map(item => <tr key={item.ordinal}><td>{item.due_on}</td><td>{money(item.amount_minor, invoice.currency)}</td></tr>)}
              </Table>
              {Number(invoice.remaining) > 0 && (data.provider ? (
                <form method="post" action="/api/v1/fin/checkout" className="studio-inline">
                  <Hidden values={{ invoiceId: invoice.id, idempotencyKey: randomUUID().replace(/-/g, '') }} />
                  <label>{t('mfin.amount_due')}<input name="amount" required inputMode="decimal" defaultValue={major(invoice.remaining, invoice.currency)} /></label>
                  <button className="action" type="submit">{t('mfin.pay_online')}</button>
                </form>
              ) : <p className="muted">{t('mfin.no_online_payment')}</p>)}
            </section>
          );
        })}
      </Panel>
      <Panel title={t('mfin.payments_receipts')} id="paiements">
        {data.payments.length === 0 ? <p>{t('empty.no_payment')}</p> : (
          <Table label={t('fin.payments')} head={[t('common.date'), t('common.amount'), t('common.state'), t('fin.receipt')]}>
            {data.payments.map(item => <tr key={item.id}><td>{moment(item.created_at)}</td><td>{money(item.amount_minor, item.currency)}</td>
              <td>{t(paymentStates[item.state])}{item.failure ? ` (${item.failure})` : ''}</td><td>{item.receipt_id ? <a href={`/documents/acte?nature=recu&id=${item.receipt_id}`}>{item.receipt}</a> : '—'}</td></tr>)}
          </Table>
        )}
      </Panel>
    </main>
  );
}
