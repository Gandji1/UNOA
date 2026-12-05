import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('ver3.title') };
}
export const dynamic = 'force-dynamic';

export default async function Verifier({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { t } = await speak();
  const { code } = await searchParams;
  if (code && /^[A-Za-z2-7]{26}$/.test(code.trim())) redirect('/verifier/' + code.trim().toUpperCase());
  return (
    <main id="contenu" className="page">
      <section className="account-panel">
        <h1>{t('ver3.title')}</h1>
        <p>{t('ver3.lead')}</p>
        {code && <p className="studio-notice" role="alert">{t('ver3.invalid')}</p>}
        <form method="get" action="/verifier" className="studio-inline">
          <label>{t('ver3.code')}<input name="code" required maxLength={26} autoComplete="off" /></label>
          <button className="action" type="submit">{t('ver3.verify')}</button>
        </form>
      </section>
    </main>
  );
}
