# Lot A3 — Documents officiels imprimables

> Écart T3 du `docs/PLAN_FINALISATION.md` : « Documents officiels en texte brut.
> Diplômes, procès-verbaux, conventions et attestations sont rendus en texte
> simple. » Un acte doit être une pièce qu'on imprime, qu'on remet et qu'on
> classe, pas un bloc `<pre>` dans un écran de travail.

## 1. Sections du TDR relues

- §16.9 et §17 — documents, scellement, vérification, archivage.
- §19 — gouvernance : procès-verbaux signables et diffusion contrôlée.
- §21 — finances : reçus et preuves de paiement vérifiées.
- §22 — stages : convention générée depuis un modèle, signatures des parties.
- §23–24 — accessibilité, langues, absence de contenu écrit en dur.

## 2. Exigences concernées

| Exigence | Ce que le lot apporte |
|---|---|
| REQ-CRED-013 | L'impression reste refusée hors document délivré ; la feuille porte l'état quand il ne s'agit pas d'un acte délivré. |
| REQ-DOC-008 | Deuxième moitié ouverte en A2 (recherche) : une pièce se retrouve puis **se sort**. |
| REQ-GOV-006 | Un procès-verbal signé devient un acte imprimable ; un brouillon n'en est jamais un. |
| REQ-STG-003, REQ-STG-005 | La convention scellée s'imprime avec les signatures des trois parties, dans l'ordre où elles ont signé. |
| REQ-FIN-010 | Le reçu existe en feuille imprimable **et** en fichier texte, composés du même acte. |
| REQ-FIN-014 | Un tiers n'apprend pas qu'un reçu existe : la réponse est 404, pas 403. |
| REQ-I18N-002 | Aucun intitulé d'acte n'est écrit dans le code ; trois textes français en dur ont été retirés. |
| REQ-A11Y-001, REQ-A11Y-002 | Feuille en une colonne, titres hiérarchisés, QR décrit, bouton d'impression réel, cibles ≥ 24 px. |

## 3. Ce qui existait déjà et n'a pas été recodé

Vérifié avant d'écrire une ligne :

- `credentialView` fournissait déjà le QR (SVG serveur), l'URL de vérification,
  le code, l'empreinte SHA-256, les signatures et l'état. **Le manque était la
  mise en page**, pas les preuves.
- `receiptDocument` produisait déjà un reçu — en texte brut, avec ses intitulés
  français écrits dans le code, et sa propre règle d'accès. Il n'a pas été
  doublé : il a été **supprimé** et la route `/api/v1/fin/receipts/:id` compose
  désormais son fichier depuis le registre des actes.
- Les procès-verbaux, conventions et reçus existaient en base avec leurs
  signatures et leurs empreintes. Rien n'a été ajouté au modèle : **aucune
  migration dans ce lot**.

## 4. Implémenté

| Élément | Fichier |
|---|---|
| Feuille d'acte commune | `apps/web/app/documents/sheet.tsx` |
| Bouton d'impression | `apps/web/app/documents/print.tsx` |
| Registre des actes | `apps/web/lib/documents/acts.ts` |
| Route imprimable | `apps/web/app/documents/acte/page.tsx` |
| Document du registre CRED | `apps/web/app/documents/voir/page.tsx` |
| Mise en page A4 et impression | `apps/web/app/styles.css` (`.doc-*`, `@page`, `@media print`) |
| Identité légale de l'émetteur | `apps/web/lib/credentials/store.ts` |

Liens d'impression branchés depuis les écrans où la pièce se trouve :
procès-verbal signé (gouvernance), convention de stage (espace étudiant),
reçu (finances, côté administration et côté payeur).

`DocumentSheet` rend : sceau dessiné depuis les initiales (aucune image à
déposer), identité légale ou nom d'usage, nature de l'acte, titre, numéro,
date, corps, signatures, QR, URL et code de vérification, empreinte, mentions
légales publiées par l'établissement.

## 5. Règles tenues

- **Aucun contenu écrit en dur.** La nature d'un document est le libellé que
  l'établissement a donné à son type. Les mentions légales viennent du site
  publié de la portée émettrice, dans sa langue par défaut — pas de l'hôte
  consulté, car un acte n'est pas une page web. Un établissement qui n'a pas
  renseigné son identité légale obtient son seul nom, et la feuille le dit
  plutôt que d'inventer.
- **Une seule logique.** Un registre décrit les natures d'actes ; la feuille, le
  contrôle d'accès et le texte téléchargeable sont communs. Ajouter un acte,
  c'est ajouter une ligne.
- **Autorisation côté serveur.** L'habilitation est vérifiée sur la portée que
  l'acte déclare, jamais sur celle demandée par l'appelant. La personne dont
  l'acte est la pièce — payeur d'un reçu, stagiaire d'une convention — le lit
  sans habilitation : c'est la sienne.
- **Rien d'inventé.** Le corps d'un acte rédigé par l'établissement est affiché
  tel quel, sans interpréter de balisage : aucun gabarit ne peut injecter de
  mise en forme ni de lien. Le reçu, lui, est composé des montants réels et
  non d'un gabarit.
- **L'empreinte n'a pas bougé.** Le SHA-256 du reçu reste calculé sur le texte
  canonique scellé à l'encaissement ; `actToText` est une présentation et ne
  touche pas à ce qui est haché.

## 6. Différence par rapport à l'état antérieur

Le reçu refusé répondait 403 ; il répond 404. Volontaire, et aligné sur le lot
A2 : un code distinct apprend à un tiers qu'une pièce existe. Consigné dans
`docs/ADR/0020-actes-imprimables.md`.

## 7. Tests

- `apps/web/test/fixtures/finance.fixture.mjs` : le reçu téléchargé porte les
  intitulés du catalogue et son numéro ; le payeur imprime sa feuille sans
  habilitation ; un tiers ne voit ni le fichier ni la feuille.
- Recette navigateur : la page `/documents/acte` passe les contrôles WCAG 2.2 AA
  au même titre que les autres écrans.
- Mesure indépendante du bandeau (cibles ≥ 24 px, aucun outil hors du fond
  marine, contraste, aucun débord de page) à 390, 360 et 320 px, après l'ajout
  de l'outil de recherche du lot A2. Deux écarts de contraste successifs y ont
  été corrigés : le bouton de compte sorti du bandeau par le retour à la ligne,
  puis la liste de langues déclarée `transparent` sur `inherit`.

## 8. Non terminé

- La pagination imprimée est laissée au navigateur : les boîtes de marge CSS avec
  `counter(page)` ne sont pas gérées par Chromium, et un numéro faux vaudrait
  moins que pas de numéro.
- Les relevés de notes et attestations suivent la même feuille dès qu'ils sont
  émis comme documents du registre ; aucun gabarit n'est fourni, conformément à
  la règle d'absence de contenu prédéfini.
- La convention de stage n'a pas de séquence de numérotation en base : la feuille
  porte un fragment stable de son identifiant plutôt qu'un numéro inventé. Un
  numéro de convention par établissement et par année relève du module STG, pas
  de la mise en page ; consigné ici pour ne pas le perdre.
