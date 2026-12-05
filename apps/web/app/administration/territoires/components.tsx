import type { AttachmentRow, ScopeTypeRow, TerritoryScope } from '@/lib/territory/store';
import { natures } from '@/lib/territory/validation';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export const natureLabels: Record<string, Key> = {
  platform: 'scope.level.platform', territory: 'scope.nature.territory', jurisdiction: 'scope.nature.jurisdiction',
  institution: 'scope.level.institution', centre: 'scope.nature.centre', academic_unit: 'scope.nature.academic_unit',
};
export const kindLabels: Record<string, Key> = {
  implantation: 'terr.footprint', regulatory: 'terr.framework',
};


export const isEstablishment = (scope: TerritoryScope) => scope.nature === 'institution' || scope.nature === 'centre';

async function AttributeFields({ scope, defaults }: { scope: TerritoryScope; defaults?: TerritoryScope }) {
  const { t } = await speak();
  return (
    <>
      <label>{t('common.label')}<input name="label" required maxLength={160} defaultValue={defaults?.label} /></label>
      <label>{t('terr.iana_zone')}<input name="timeZone" maxLength={64} placeholder="Africa/Porto-Novo"
        defaultValue={defaults?.time_zone ?? ''} /></label>
      <label>{t('terr.currency_iso')}<input name="currency" maxLength={3} placeholder={t('terr.hint_currency')}
        defaultValue={defaults?.currency ?? ''} /></label>
      <label>{t('terr.regional_format')}<input name="locale" maxLength={35} placeholder="fr-BJ"
        defaultValue={defaults?.locale ?? ''} /></label>
      <label>{t('terr.present_until')}<input type="datetime-local" name="presentUntil"
        defaultValue={defaults?.present_until ? defaults.present_until.toISOString().slice(0, 16) : ''} /></label>
      {(defaults ? isEstablishment(defaults) : true) ? (
        <>
          <label>{t('terr.legal_identity')}<input name="legalName" maxLength={200} defaultValue={defaults?.legal_name ?? ''} /></label>
          <label className="studio-wide">{t('terr.published_contacts')}<textarea name="contact" maxLength={500}
            defaultValue={defaults?.contact ?? ''} /></label>
        </>
      ) : null}
    </>
  );
}

export async function TerritoryEditor({ scope }: { scope: TerritoryScope }) {
  const { t } = await speak();
  return (
    <details className="studio-panel">
      <summary>{t('terr.edit_scope')}</summary>
      <form method="post" action={`/api/v1/territories/scopes/${scope.id}/update`} className="studio-form">
        <input type="hidden" name="scopeId" value={scope.id} />
        <AttributeFields scope={scope} defaults={scope} />
        <p className="studio-wide">{t('terr.legal_only')}</p>
        <div className="studio-wide"><button className="action" type="submit">{t('common.save')}</button></div>
      </form>
    </details>
  );
}

export async function ChildEditor({ scope, types }: { scope: TerritoryScope; types: ScopeTypeRow[] }) {
  const { t } = await speak();
  const allowed = types.filter(type => type.parents.includes(scope.type_code));
  if (allowed.length === 0) {
    return (
      <section className="studio-panel">
        <h2>{t('terr.create_child')}</h2>
        <p>Aucun type n’est déclaré sous « {scope.type_label} ». Déclarez d’abord la hiérarchie à la racine.</p>
      </section>
    );
  }
  return (
    <details className="studio-panel">
      <summary>{t('terr.create_child')}</summary>
      <form method="post" action="/api/v1/territories/scopes" className="studio-form">
        <input type="hidden" name="scopeId" value={scope.id} />
        <input type="hidden" name="parentId" value={scope.id} />
        <label>{t('common.type')}<select name="typeCode" required>
          {allowed.map(type => (
            <option key={type.code} value={type.code}>{type.label} · {t(natureLabels[type.nature])}</option>
          ))}
        </select></label>
        <label>{t('terr.present_from')}<input type="datetime-local" name="presentFrom" required /></label>
        <AttributeFields scope={scope} />
        <p className="studio-wide">{t('terr.presence_inside')}</p>
        <div className="studio-wide"><button className="action" type="submit">{t('terr.create_scope')}</button></div>
      </form>
    </details>
  );
}

export async function LabelEditor({ scope }: { scope: TerritoryScope }) {
  const { t } = await speak();
  return (
    <details className="studio-panel">
      <summary>{t('terr.add_label')}</summary>
      <form method="post" action={`/api/v1/territories/scopes/${scope.id}/labels`} className="studio-form">
        <input type="hidden" name="scopeId" value={scope.id} />
        <label>{t('common.language')}<input name="language" required maxLength={6} placeholder="fr" pattern="[a-z]{2,3}(-[A-Z]{2})?" /></label>
        <label>{t('terr.designation')}<input name="label" required maxLength={160} /></label>
        <div className="studio-wide"><button className="action" type="submit">{t('terr.save_label')}</button></div>
      </form>
    </details>
  );
}

export async function AttachmentEditor({ scope, targets }: { scope: TerritoryScope; targets: TerritoryScope[] }) {
  const { t } = await speak();
  return (
    <details className="studio-panel">
      <summary>{t('terr.attach')}</summary>
      <form method="post" action={`/api/v1/territories/scopes/${scope.id}/attachments`} className="studio-form">
        <input type="hidden" name="scopeId" value={scope.id} />
        <label>{t('terr.attachment_kind')}<select name="kind" required>
          {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
        </select></label>
        <label>{t('terr.target_scope')}<select name="territoryId" required>
          {targets.map(target => (
            <option key={target.id} value={target.id}>{target.label} · {t(natureLabels[target.nature])}</option>
          ))}
        </select></label>
        <label>{t('common.start_utc')}<input type="datetime-local" name="effectiveFrom" required /></label>
        <label>{t('terr.optional_end')}<input type="datetime-local" name="effectiveUntil" /></label>
        <label className="studio-wide">{t('common.justification')}<textarea name="reason" maxLength={500} required /></label>
        <div className="studio-wide"><button className="action" type="submit">{t('terr.save_attachment')}</button></div>
      </form>
    </details>
  );
}

export async function AttachmentClosure({ scope, attachment }: { scope: TerritoryScope; attachment: AttachmentRow }) {
  const { t } = await speak();
  return (
    <form method="post" action={`/api/v1/territories/attachments/${attachment.id}/close`} className="studio-form">
      <input type="hidden" name="scopeId" value={scope.id} />
      <label>{t('common.end_utc')}<input type="datetime-local" name="effectiveUntil" required /></label>
      <button className="action" type="submit">{t('act.close_item')}</button>
    </form>
  );
}

export async function TypeEditor({ scope, types }: { scope: TerritoryScope; types: ScopeTypeRow[] }) {
  const { t } = await speak();
  return (
    <details className="studio-panel">
      <summary>{t('terr.declare_type')}</summary>
      <form method="post" action="/api/v1/territories/types" className="studio-form">
        <input type="hidden" name="scopeId" value={scope.id} />
        <label>{t('common.code')}<input name="code" required maxLength={63} pattern="[a-z][a-z0-9_]*" placeholder="region" /></label>
        <label>{t('common.label')}<input name="label" required maxLength={120} /></label>
        <label>{t('common.nature')}<select name="nature" required defaultValue="territory">
          {natures.map(value => <option key={value} value={value}>{t(natureLabels[value])}</option>)}
        </select></label>
        <fieldset className="studio-wide">
          <legend>{t('terr.allowed_parents')}</legend>
          {types.length === 0 ? <p>{t('terr.no_type')}</p> : types.map(type => (
            <label className="studio-checkbox" key={type.code}>
              <input type="checkbox" name="parentTypes" value={type.code} />{type.label}
            </label>
          ))}
        </fieldset>
        <p className="studio-wide">La nature plateforme ne prend aucun parent ; toute autre nature en exige au moins un.</p>
        <div className="studio-wide"><button className="action" type="submit">{t('terr.declare_type_submit')}</button></div>
      </form>
    </details>
  );
}
