import type { PublicProgram } from '@/lib/catalog/public';
import { regulatoryLabels } from '@/lib/catalog/public';
import { speak } from '@/lib/i18n/locale';

const tone = (status: string) => status === 'authorized' ? 'ok' : status === 'conditional' || status === 'non_degree' ? 'info'
  : status === 'suspended' || status === 'expired' ? 'danger' : 'muted';

// Card of a published programme, as in the reference catalogue.
export async function ProgramCard({ item, compare }: { item: PublicProgram; compare?: boolean }) {
  const { t } = await speak();
  return (
    <li className="program-card">
      <div className="card-top"><span className="code">{item.code}</span><span className="cycle">{item.kind_label}</span></div>
      <span className={'status badge-' + tone(item.regulatory_status)}>{t(regulatoryLabels[item.regulatory_status])}</span>
      <h3><a href={`/formations/${item.program_id}`}>{item.title}</a></h3>
      <p className="muted">{item.owner_label}{item.field_label ? ' · ' + item.field_label : ''}</p>
      <div className="card-facts"><span>{item.duration} · {item.delivery_mode}</span><span>{item.languages.join(', ')}</span></div>
      <div className="card-actions">
        <a className="action small" href={`/formations/${item.program_id}`}>{t('card.see')}</a>
        <span className={'badge badge-' + (item.admission_open ? 'ok' : 'muted')}>{item.admission_open ? t('pub.applications_open') : t('pub.applications_closed')}</span>
        {compare && <label className="compare"><input type="checkbox" name="id" value={item.program_id} /> {t('card.compare')}</label>}
      </div>
    </li>
  );
}
