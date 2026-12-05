import { randomUUID } from 'node:crypto';
import type { Definition, Version } from '@/lib/config/store';
import type { Key } from '@unoa/domain/i18n';
import { speak } from '@/lib/i18n/locale';

export const kindLabels: Record<string, Key> = {
  text: 'conf.kind.text', boolean: 'conf.kind.boolean', number: 'conf.kind.number', choice: 'conf.kind.choice',
};
export const stateLabels: Record<string, Key> = { draft: 'state.draft', review: 'state.review', approved: 'state.approved_m', published: 'state.published_m' };

export async function formatValue(value: string | boolean | number | null) {
  const { t } = await speak();
  if (value === null) return t('conf.no_value');
  if (typeof value === 'boolean') return value ? t('common.yes') : t('common.no');
  return String(value);
}


export async function DefinitionEditor({ scopeId, types }: { scopeId: string; types: { code: string; label: string }[] }) {
  const { t } = await speak();
  return (
    <details className="studio-panel">
      <summary>{t('conf.create_definition')}</summary>
      <form method="post" action="/api/v1/config/definitions" className="studio-form">
        <input type="hidden" name="scopeId" value={scopeId} />
        <label>{t('common.key')}<input name="key" required maxLength={96} placeholder="exemple.parametre" /></label>
        <label>{t('common.label')}<input name="label" required maxLength={120} /></label>
        <label className="studio-wide">{t('common.description')}<textarea name="description" maxLength={500} required /></label>
        <label>{t('common.type')}<select name="kind">{Object.entries(kindLabels).map(([key, label]) =>
          <option key={key} value={key}>{t(label)}</option>
        )}</select></label>
        <label>{t('conf.optional_default')}<input name="defaultValue" maxLength={1000} aria-describedby="default-format" /></label>
        <p id="default-format" className="studio-wide">{t('conf.boolean_help')}</p>
        <fieldset className="studio-wide">
          <legend>{t('conf.allowed_scope_types')}</legend>
          {types.map(type => (
            <label className="studio-checkbox" key={type.code}>
              <input type="checkbox" name="allowedTypes" value={type.code} />{type.label}
            </label>
          ))}
        </fieldset>
        <label className="studio-checkbox"><input type="checkbox" name="inherits" defaultChecked />{t('conf.allow_inheritance')}</label>
        <label className="studio-checkbox"><input type="checkbox" name="allowOverride" />{t('conf.allow_overrides')}</label>
        <details className="studio-wide">
          <summary>{t('conf.bounds')}</summary>
          <div className="studio-form">
            <label>{t('conf.minimum')}<input name="minimum" type="number" step="any" /></label>
            <label>{t('conf.maximum')}<input name="maximum" type="number" step="any" /></label>
            <label className="studio-wide">{t('conf.choices')}<textarea name="choices" maxLength={3900} /></label>
          </div>
        </details>
        <div className="studio-wide"><button className="action" type="submit">{t('conf.create_definition_submit')}</button></div>
      </form>
    </details>
  );
}

export async function DraftEditor({ def, scopeId }: { def: Definition; scopeId: string }) {
  const { t } = await speak();
  return (
    <details className="studio-panel">
      <summary>{t('conf.propose_value')}</summary>
      <form method="post" action="/api/v1/config/values" className="studio-form">
        <input type="hidden" name="scopeId" value={scopeId} />
        <input type="hidden" name="key" value={def.key} />
        <input type="hidden" name="requestId" value={randomUUID()} />
        <label>Valeur
          {def.kind === 'boolean' ? <select name="value" required><option value="true">{t('common.yes')}</option><option value="false">{t('common.no')}</option></select>
            : def.kind === 'choice' ? <select name="value" required>{def.choices.map(option =>
              <option key={option} value={option}>{option}</option>
            )}</select>
              : def.kind === 'number' ? <input name="value" type="number" step="any" min={def.minimum ?? undefined} max={def.maximum ?? undefined} required />
                : <input name="value" maxLength={1000} required />}
        </label>
        <label>{t('conf.effective_datetime')}<input type="datetime-local" name="effectiveFrom" required /></label>
        <label className="studio-wide">{t('common.justification')}<textarea name="reason" maxLength={500} required /></label>
        <div className="studio-wide"><button className="action" type="submit">{t('conf.create_draft')}</button></div>
      </form>
    </details>
  );
}

export function VersionAction({ version, action, label, baseline }: {
  version: Version; action: string; label: string; baseline: number | null;
}) {
  return (
    <form method="post" action={`/api/v1/config/versions/${version.id}/${action}`}>
      <input type="hidden" name="scopeId" value={version.scope_id} />
      <input type="hidden" name="key" value={version.definition_key} />
      <input type="hidden" name="previewVersion" value={baseline ?? ''} />
      <button className="action" type="submit">{label}</button>
    </form>
  );
}
