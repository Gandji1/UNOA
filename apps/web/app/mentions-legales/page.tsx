import type { Metadata } from 'next';
import { SiteTextPage } from '../site-text';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('shell.legal') };
}
export const dynamic = 'force-dynamic';

export default function Page() {
  return <SiteTextPage field="legal_notice" title="Mentions légales" />;
}
