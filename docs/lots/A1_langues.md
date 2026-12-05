# Lot A1 — Langues de l’interface

Relecture du 4 décembre 2026 : TDR §I18N (REQ-I18N-001 à 010), §3 (définition de Done : « traduction/internationalisation »), §16.9 (accessibilité et faible connexion), §13 (notifications selon la langue), plan de finalisation palier A.

Constat qui ouvre le lot : 688 phrases d’interface étaient écrites en dur en français dans les 84 écrans. Seules les notifications et le site public étaient bilingues. Une université ouest-africaine ne peut pas accueillir un étudiant anglophone dans ces conditions.

## Décisions

- **Le catalogue est livré avec la release, pas saisi en base.** `packages/domain/src/strings/fr.ts` porte la langue de référence ; `en.ts` est typé `Record<keyof typeof fr, string>`, donc **une clé manquante en anglais empêche la compilation**. C’est la garantie structurelle contre une langue à moitié traduite. ADR : le dictionnaire est une ressource externalisée du code métier (REQ-I18N-002), pas une table à remplir avant de pouvoir afficher un écran.
- **Ce qu’un établissement change sans release** vit en base : les langues qu’il propose, les mots qu’il préfère pour ses propres structures, la préférence de chaque personne, son année universitaire et ses jours non ouvrés.
- **Repli explicite** (REQ-I18N-008) : surcharge de l’établissement → catalogue de la langue choisie → langue de référence. Jamais de clé brute affichée. `falls(clé)` dit si une clé est repliée, ce que l’éditeur de traductions montre.
- **La langue de l’interface est indépendante de celle des cours** (REQ-I18N-001) : l’écran de préférences affiche les deux côte à côte.
- **Ordre de résolution** : choix gardé dans ce navigateur → préférence enregistrée → langue par défaut **effectivement publiée** par l’établissement → `Accept-Language` → langue du site publié → langue de référence. Une liste héritée du niveau supérieur compte ; la liste de repli « toutes les langues actives » ne porte aucun défaut, pour que le navigateur du lecteur décide.
- **Formats** (REQ-I18N-004, 005) : nombres, pourcentages, montants, dates et listes passent par `Intl` avec la langue résolue ; les fuseaux viennent de la base IANA du moteur, donc un changement d’heure légale est suivi sans release.

## Base (migration 0041)

| Table | Rôle |
|---|---|
| `locale` | langues d’interface, une seule de référence, activables |
| `scope_locale` | langues proposées par portée, héritées vers le bas, une seule par défaut |
| `account_preference` | langue, fuseau et écriture des dates de chaque personne |
| `translation` | surcharges et terminologie par portée et par langue |
| `academic_calendar`, `calendar_period` | année universitaire et ses périodes |
| `non_working_day` | jours fériés, fermetures et jours sans examen, ponctuels ou annuels |

Fonctions : `scope_chain`, `interface_locales`, `translations`, `non_working_days` (lecture définie, le rôle web ne lit pas les tables de portée directement). Permissions `i18n.read` et `i18n.write`, accordées aux rôles qui tiennent déjà `config.read` et `config.write`.

Vérifié en base : liste héritée au campus, mot le plus proche qui gagne (`Faculté` au pays, `Collège` à l’université, le campus voit `Collège`), repli vide pour une langue sans surcharge, jour annuel étendu à chaque année de la fenêtre, période hors de l’année refusée (`U0422`), 29 février annuel refusé, deuxième langue par défaut refusée.

## Interface

- `/preferences` : langue, fuseau, écriture des dates, aperçu immédiat des formats, et la liste des langues de ses cours pour montrer qu’elles sont indépendantes.
- Sélecteur de langue dans l’en-tête, disponible **sans être connecté** (le choix tient dans un cookie du navigateur) ; il fonctionne sans script, et s’applique au changement quand le script est là.
- `POST /api/v1/me/preferences` : contrôle d’origine, langue refusée si l’établissement ne la propose pas (422), fuseau vérifié contre la base IANA (422), enregistrement en base pour une personne connectée.
- `html lang` et `dir` suivent la langue résolue.

## Écrans migrés

Socle : `layout`, `shell`, menu complet (navigation, création, sections, descriptions des studios).
Écrans : `/preferences`, `/apprendre`, `/evaluations`, `/evaluations/gestion`, `/evaluations/copie`, `/administration`.
Dictionnaires partagés migrés : genres de questions (`@unoa/domain/assessment`), genres d’épreuves et visibilité des corrigés (`lib/assessments/store`).

## Studio des langues

`/administration/langues` et `/api/v1/i18n` : langues proposées (avec ce qui est hérité et ce qui appartient au périmètre), langues de la plateforme avec le nombre de textes manquants par langue, éditeur de mots avec recherche par clé ou par mot et signalement des clés repliées, année universitaire et ses périodes, jours non ouvrés ponctuels ou annuels. Règles tenues côté serveur : une langue sans textes livrés ne peut pas être proposée, un établissement garde au moins une langue, une seule langue par défaut, une période reste dans son année, un 29 février ne revient pas chaque année.

## Migration intégrale des textes (5 décembre 2026)

L’audit d’ouverture (688 phrases) était lui-même incomplet : son extracteur ne voyait pas les fragments de JSX voisins d’une interpolation (`Compte ·` puis `· créé le`), ni les morceaux de littéraux gabarits. Un second extracteur, qui lit le texte entre `>`/`}` et `<`/`{` et découpe chaque littéral gabarit sur ses `${…}`, a porté la liste de travail de 205 à 266 entrées. Les 266 sont traitées : `apps/web/app/**` ne contient plus aucune phrase française, et les textes composés dans `apps/web/lib/**` passent tous par le catalogue. Environ 400 clés ont été ajoutées à `fr.ts` et à `en.ts`, par sections commentées (guide de mise en route, assistants de création, éditeur de leçons, studio des cours, notes et saisie, espace entreprise, textes composés).

### Cinq voix, une par destinataire (ADR-0018)

Un texte ne se traduit pas « dans la langue courante » : il se traduit dans la langue de celui à qui il est adressé. Le code tient donc cinq voix distinctes et ne les mélange plus.

| Voix | Destinataire | Appel |
|---|---|---|
| Écran | le lecteur devant la page | `speak()` |
| Notification | chaque destinataire, une par langue | `Said` / `spoken` |
| Document scellé, trace, export | l’établissement, une fois pour toutes | `documentVoice(store, scopeId)` |
| Document personnel | son titulaire | `personVoice(store, accountId)` |
| Diagnostic machine | le développeur du client API | `diagnostic` |

Le `title` d’une réponse `problem+json` est réglé dans la langue de base : RFC 9457 l’adresse au client logiciel, et aucun de ces 1182 messages n’atteint un navigateur — `lib/server/route.ts` redirige un envoi de formulaire vers `?error=<statut>` et l’écran lit `error.<statut>` dans le catalogue. Une charge utile API transporte désormais la clé de catalogue et, si la phrase a besoin de nombres, un objet `values` ; l’écran résout. Les exports qui quittent la plateforme (CSV de paie, vérification de pièce officielle, conditions de soutenance au moment de l’autorisation) sont au contraire résolus côté serveur avec la voix de l’établissement, parce qu’un fichier déjà parti ne se retraduit pas.

### Garde-fou REQ-I18N-010

La recette relit chaque réponse HTML et échoue si elle y trouve une clé de catalogue brute (les `<code>` et les champs cachés sont retirés d’abord, ils ont le droit de porter une clé). Il a effectivement attrapé quatre écrans qui rendaient une clé non résolue (`/etudiant`, `/administration/admissions?application=…`, `/administration/guide`, `/administration/notes/saisie`), et quatre charges utiles d’API qui renvoyaient encore des clés (CSV de paie, vérification externe, statut d’étudiant, libellés de session). Toute une classe de bogues en découlait : un dictionnaire `Record<string, Key>` lu sans `t(...)` affiche sa clé. Treize sites de ce genre ont été corrigés.

### Contenu académique

Aucun contenu académique n’est entré dans le code à cette occasion. Les types de départ d’un assistant (`standardTypes`) sont créés **dans la langue de la personne qui les demande** (`personVoice`) puis deviennent des données ordinaires, renommables et traduisibles comme les autres ; ce ne sont pas des constantes affichées.

## Reste à faire dans ce lot

- Traduction des titres de structures et de programmes (REQ-I18N-003) branchée sur `scope_label` et sur les intitulés de programmes.
- Adaptation pédagogique par territoire (REQ-I18N-007).
- Tests : bascule de langue par rôle, repli explicite, échéances aux changements d’heure (REQ-I18N-009).

## Rapport provisoire

```text
Lot : A1 — Langues de l’interface (en cours : 003, 007, 009 restent)
Références TDR relues : §I18N complet, §3 (définition de Done), §13 (notifications), §16.9
Exigences concernées : REQ-I18N-010 (VERIFIE) ; 001, 002, 004, 005, 006, 008 (EN_COURS avec preuve) ; 003, 007, 009 à faire
Implémenté : migration 0041 et droits, moteur @unoa/domain/i18n (catalogue typé fr/en, repli explicite, formats Intl), résolution serveur, route de préférences, écran /preferences, sélecteur de langue hors connexion, studio /administration/langues et API /api/v1/i18n, migration intégrale des 84 écrans et des textes composés de lib/**, cinq voix d’adressage, voix diagnostic pour problem+json, garde-fou de recette contre les clés brutes
Tests et commandes exécutés : npx tsc --noEmit sans erreur ; pnpm build « Compiled successfully » ; pnpm test 53/53 ; recette HTTP 29/29 (dont le garde-fou REQ-I18N-010 sur chaque réponse) ; python automation/verifier_tracabilite.py PASS
Sécurité et isolation : langue refusée si l’établissement ne la propose pas (422), fuseau vérifié contre la base IANA, contrôle d’origine, surcharges lues par fonction définie et filtrées par la chaîne des portées ; aucune autorisation déplacée par ce lot
Configuration régionale testée : université et campus aux listes et aux mots différents, liste héritée, repli vérifié, année universitaire au fuseau Africa/Porto-Novo, jour férié annuel étendu, décalage d’heure légale vérifié
Différences par rapport au TDR : la langue des diagnostics API est réglée à la langue de base plutôt que traduite — ADR-0018, avec la preuve qu’aucun de ces messages n’atteint un écran
Non terminé / blocage externe : REQ-I18N-003 (traduction des intitulés de structures et de programmes), REQ-I18N-007 (adaptation pédagogique par territoire), REQ-I18N-009 (tests d’échéances aux changements d’heure légale) ; aucun blocage externe
Matrice/log/ADR mis à jour : oui (REQ-I18N-010 VERIFIE, ADR-0018, journal, registre de décisions)
Critère Done : PASS pour REQ-I18N-010 ; FAIL pour le lot A1 dans son ensemble — EN_COURS
```
