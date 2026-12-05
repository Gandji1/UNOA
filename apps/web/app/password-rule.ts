import 'server-only';
import { iamSettings } from '@/lib/iam/settings';
import { developmentMode } from '@/lib/iam/local';
import { speak } from '@/lib/i18n/locale';

// The form rule mirrors the server rule: one character while development mode is on.
export async function passwordRule() {
  const settings = iamSettings();
  const relaxed = settings ? await developmentMode(settings).catch(() => false) : false;
  const { t } = await speak();
  return relaxed
    ? { minLength: 1, help: t('password.development_rule') }
    : { minLength: 12, help: t('password.standard_rule') };
}
