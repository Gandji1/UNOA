import type { Key } from '@unoa/domain/i18n';

export const applicationStates: Record<string, [Key, 'ok' | 'warn' | 'muted' | 'info' | 'danger']> = {
  draft: ['cand.state.draft', 'warn'], submitted: ['cand.state.submitted', 'info'], incomplete: ['cand.state.incomplete', 'warn'],
  review: ['cand.state.review', 'info'], decided: ['cand.state.decided', 'ok'], accepted: ['cand.state.accepted', 'ok'],
  declined: ['cand.state.declined', 'muted'], withdrawn: ['cand.state.withdrawn', 'muted'],
};
export const decisionLabels: Record<string, Key> = {
  admitted: 'cand.decision.admitted', conditional: 'cand.decision.conditional',
  waitlisted: 'cand.decision.waitlisted', refused: 'cand.decision.refused',
};
export const documentStates: Record<string, [Key, 'ok' | 'warn' | 'muted' | 'info' | 'danger']> = {
  deposited: ['cand.document.deposited', 'info'], verified: ['cand.document.verified', 'ok'],
  rejected: ['cand.document.rejected', 'danger'], replaced: ['cand.document.replaced', 'muted'],
};
