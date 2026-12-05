import type { Metadata } from 'next';
import { money, paymentForCheckout, paymentStates } from '@/lib/finance/store';
import { ActionForm } from '../../administration/forms';
import { learner, refusedAs } from '../../apprendre/session';
import { Notice } from '@/lib/i18n/ui';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('pay.title') };
}
export const dynamic = 'force-dynamic';

// Checkout of the fictitious sandbox provider: the choice made here reaches the
// platform only as a signed provider event, exactly like a real provider's.
export default async function Sandbox({ searchParams }: { searchParams: Promise<{ ref?: string; error?: string; message?: string }> }) {
  const { t } = await speak();
  const { settings, actor } = await learner();
  const search = await searchParams;
  const payment = search.ref ? await paymentForCheckout(settings, actor, search.ref).catch(refusedAs(null)) : null;
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <p className="eyebrow">{t('pay.sandbox')}</p>
        <h1>{t('pay.title')}</h1>
        <Notice t={t} error={search.error} />
        {!payment ? <p role="alert">{t('pay.not_found')}</p> : <>
          <p>{t('pay.invoice_line', { number: payment.number, amount: money(payment.amount_minor, payment.currency), state: t(paymentStates[payment.state]) })}</p>
          {payment.state === 'pending_provider' ? (
            <div className="studio-actions">
              <ActionForm inline action="/api/v1/fin/sandbox" back="/finances" hidden={{ ref: payment.provider_ref, outcome: 'succeeded' }} submit={t('pay.confirm')} />
              <ActionForm inline action="/api/v1/fin/sandbox" back="/finances" hidden={{ ref: payment.provider_ref, outcome: 'failed', reason: 'mobile_money_insufficient_funds' }} submit={t('pay.simulate_failure')} />
            </div>
          ) : <p><a href="/finances">{t('pay.back')}</a></p>}
        </>}
      </section>
    </main>
  );
}
