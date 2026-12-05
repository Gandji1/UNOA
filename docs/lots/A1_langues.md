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

## Reste à faire dans ce lot

- Migrer les écrans restants et les dictionnaires de libellés encore en français dans `lib/**` et `app/**/components.tsx`.
- Traduction des titres de structures et de programmes (REQ-I18N-003) branchée sur `scope_label` et sur les intitulés de programmes.
- Adaptation pédagogique par territoire (REQ-I18N-007).
- Garde-fou automatique qui refuse tout texte en dur dans l’interface (REQ-I18N-010).
- Tests : bascule de langue par rôle, repli explicite, échéances aux changements d’heure (REQ-I18N-009).

## Rapport provisoire

```text
Lot : A1 — Langues de l’interface (en cours)
Références TDR relues : §I18N complet, §3, §13, §16.9
Exigences concernées : REQ-I18N-001, 002, 004, 005, 006, 008 (EN_COURS avec preuve) ; 003, 007, 009, 010 à faire
Implémenté : migration 0041 et droits, moteur @unoa/domain/i18n (catalogue typé, repli, formats), résolution serveur, route de préférences, écran /preferences, sélecteur de langue, studio /administration/langues et API /api/v1/i18n, menu et six écrans migrés
Tests et commandes exécutés : base 7/7, unitaires 51/51, types sans erreur, build complet, recette HTTP 29/29 dont exerciseLanguages
Sécurité et isolation : langue refusée si non proposée par l’établissement, fuseau vérifié, contrôle d’origine, surcharges lues par fonction définie et filtrées par la chaîne des portées
Configuration régionale testée : université et campus aux listes et aux mots différents, liste héritée, repli vérifié, année universitaire au fuseau Africa/Porto-Novo, jour férié annuel étendu, décalage d’heure légale vérifié
Différences par rapport au TDR : néant
Non terminé : écrans restants, éditeur de traductions, garde-fou, tests de fuseaux ; le lot n’est pas déclaré fini
Critère Done : FAIL (points 2, 5, 8, 11 non satisfaits) — EN_COURS
```
