import type { Metadata } from 'next';
import { SiteTextPage } from '../site-text';
import { speak } from '@/lib/i18n/locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await speak();
  return { title: t('about.title') };
}
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { t } = await speak();
  return <SiteTextPage field="about" title={t('about.title')} />;
}
