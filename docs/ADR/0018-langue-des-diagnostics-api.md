# ADR-0018 — Langue des diagnostics API et des libellés transportés

- Date : 2026-12-05
- Statut : appliqué
- Contexte : la plateforme doit être lisible dans la langue de chaque personne (REQ-I18N-010). L'audit a montré que trois familles de textes se mélangeaient dans le code : ce qu'une personne lit à l'écran, ce qu'un document scellé porte, et ce qu'une réponse `application/problem+json` transporte vers un client logiciel. Confondre les trois conduit soit à traduire des diagnostics machine (une même erreur devient plusieurs chaînes), soit à geler des écrans en français.

## Décision

1. **Quatre voix distinctes, une par destinataire** (`apps/web/lib/i18n/`) :
   - un écran parle la langue du lecteur — `speak()` ;
   - une notification parle la langue de chaque destinataire — `Said` / `spoken` ;
   - un document scellé, une trace ou un export parlent une fois la langue de l'établissement — `documentVoice(store, scopeId)` ;
   - un document personnel parle la langue de son titulaire — `personVoice(store, accountId)`.
2. **Un diagnostic est une cinquième voix, et elle ne se traduit pas** : le `title` et le `detail` d'une réponse `problem+json` sont réglés dans la langue de base de la plateforme — `diagnostic` (`apps/web/lib/i18n/document.ts`). RFC 9457 adresse ces champs au développeur du client, pas à la personne devant l'écran. Une seule formulation identifie donc un seul refus, ce qui garde les journaux et les tests comparables.
3. **Aucun de ces diagnostics n'atteint un navigateur** : `lib/server/route.ts` redirige un envoi de formulaire vers `?error=<statut>`, et l'écran lit la clé `error.<statut>` du catalogue. La personne voit toujours un texte du catalogue, jamais le `title` du problème.
4. **Une charge utile API transporte des clés de catalogue, pas des libellés traduits** : quand une réponse décrit un état (conditions de soutenance, étapes d'un assistant, motifs d'un refus), elle renvoie la clé et, si la phrase a besoin de nombres, un objet `values`. L'écran résout la clé dans la langue de son lecteur. Un client tiers reçoit ainsi une valeur stable et neutre, pas une chaîne qui change avec la langue de l'appelant.
5. **Exception assumée des exports et des pièces scellées** : un CSV de paie, une vérification de pièce officielle ou un procès-verbal résolvent les clés côté serveur avec la voix de l'établissement, parce que le fichier quitte la plateforme et doit rester lisible tel quel.

## Conséquences

- Le garde-fou de recette (REQ-I18N-010) relit chaque réponse HTML à la recherche de clés de catalogue brutes ; il a effectivement attrapé quatre écrans qui rendaient une clé non résolue.
- Les tests qui lisaient une phrase française dans une charge utile API ont été réécrits : ils vérifient la clé et les `values` dans la réponse, et la phrase rendue sur l'écran (`test/fixtures/doctorate.fixture.mjs`).
- `fr.ts` reste le catalogue de référence ; `en.ts` étant typé `Record<keyof typeof fr, string>`, toute clé ajoutée sans traduction anglaise casse la compilation.
- Un futur client mobile ou une API publique peuvent afficher leurs propres libellés à partir des mêmes clés, sans dépendre des chaînes du web.
