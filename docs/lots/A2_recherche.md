# Lot A2 — Recherche globale

Palier A du [plan de finalisation](../PLAN_FINALISATION.md), incomplétude
transversale **T2** : « Aucune recherche globale. On ne trouve un cours, une
personne, un document ou une décision qu'en connaissant le chemin. »

## Références TdR relues

- TDR §A2 (barre unique, index tenu en base, résultats filtrés par habilitation,
  accès clavier).
- TDR §IAM — autorisation serveur pour chaque action, isolation inter-entités,
  trace des accès refusés.
- TDR §I18N — aucun texte d'interface dans le code.
- TDR §A11Y — clavier, lecteur d'écran, mobile.
- `docs/MATRICE_ACCES.md` — permissions de lecture par module.

## Exigences concernées

| Exigence | Objet | Effet du lot |
|---|---|---|
| REQ-DOC-008 | Rechercher contenus avec ACL appliquées | passe de `NON_DEMARRE` à `EN_COURS` : c'est l'exigence que ce lot ouvre |
| REQ-IAM-010 | Contrôle des droits dans les services **et** en base | renforcée : le contrôle est porté par la fonction SQL |
| REQ-IAM-011 | Tracer les tentatives d'accès refusées | renforcée : `search.access` journalisé |
| REQ-SEC-002 | Contrôle d'accès serveur sur chaque endpoint | renforcée : `/api/v1/search` passe par `studioGet` |
| REQ-I18N-002 | Dictionnaire et ressources i18n externalisées | renforcée : 27 clés en français et en anglais, aucun texte en dur |
| REQ-A11Y-001 | Navigation clavier et sémantique accessible | renforcée : `role="search"`, `aria-current`, `aria-live` |

Le plan de finalisation traite la recherche comme une **incomplétude
transversale** (T2) plutôt que comme un module : elle sert les quarante-quatre
modules sans leur appartenir. Son avancement se lit donc d'abord sur REQ-DOC-008
et sur le suivi du palier A, non sur un module dédié de la matrice.

## Décision structurante : aucun index à resynchroniser

Le TdR parle d'« index tenu en base ». Deux lectures étaient possibles :
une table d'index alimentée par des déclencheurs ou un worker, ou une
interrogation directe des tables des modules.

**Retenu : interrogation directe**, documentée dans
[ADR-0019](../ADR/0019-recherche-globale.md). Une table d'index aurait
constitué une seconde source de vérité : un résultat pourrait survivre à
l'enregistrement supprimé, contredire un titre corrigé, ou — le plus grave —
rester visible après le retrait d'une habilitation, le temps d'une
resynchronisation. La fonction `unoa.search_all` lit les tables des modules et
réutilise **la permission de lecture de chaque module**, déclarée dans la table
`unoa.search_kind`. Le coût est une requête sur douze tables ; chacune porte un
index d'expression GIN, et la recette vérifie que le planificateur l'emploie.

## Implémenté

### Base — `packages/db/migrations/0043_search.sql`

- `unoa.fold(text)` : minuscules, ligatures, puis décomposition Unicode et
  retrait des marques combinantes. Les formes composée (« é », U+00E9) et
  décomposée (e + U+0301) se trouvent donc l'une l'autre, et une saisie sans
  accent trouve le texte accentué. IMMUTABLE, donc indexable.
- Garde explicite : la base doit être en UTF8, avec un message lisible à la
  migration plutôt qu'une erreur à la première recherche.
- `unoa.searchable(a, b, c, d)` et `unoa.search_terms(phrase)` —
  `websearch_to_tsquery` accepte une saisie libre sans jamais lever d'erreur de
  syntaxe. Configuration `simple` : le catalogue est multilingue, aucun
  analyseur morphologique unique ne convient à toutes les langues offertes.
- `unoa.readable_scopes(reader, permission)` : les portées où le lecteur détient
  la permission. C'est la règle de `unoa.has_scope_permission` lue dans l'autre
  sens — celle-ci remonte les ascendants d'une ressource connue, celle-là
  descend les habilitations vers les portées atteintes. Évaluée une fois par
  permission, pas une fois par ligne.
- `unoa.search_kind` : les douze natures, chacune reliée à la permission qui la
  gouverne. Ajouter une nature ne demande aucune retouche applicative.
- `unoa.search_all(reader, phrase, natures, plafond)` et
  `unoa.search_counts(reader, phrase)`, SECURITY DEFINER comme les autres
  modèles de lecture : le rôle web n'obtient que l'exécution, jamais le SELECT
  sur les douze tables.
- Quinze index d'expression GIN. Invariant tenu : **une expression
  `searchable()` ne porte que sur une seule table et correspond exactement à un
  index** — sinon le planificateur ne l'emploierait pas.

Natures couvertes : formations, unités d'enseignement, cours, leçons, séances,
structures, personnes, étudiants, documents délivrés, décisions, entreprises,
offres.

### Application

- `apps/web/lib/search/store.ts` — borne la saisie (120 caractères), refuse une
  nature inconnue, trace la recherche.
- `apps/web/app/api/v1/search/route.ts` — passe par `studioGet` : session
  obligatoire, 403 journalisé sous `search.access`.
- `apps/web/app/recherche/page.tsx` et `field.tsx` — résultats groupés par
  nature avec compteurs, lien profond par résultat, états vides distincts
  (phrase absente / aucun résultat), avertissement quand le plafond est atteint.
- `apps/web/app/shell.tsx` — une **entrée** de recherche dans la barre d'outils
  de chaque écran, au même rang que la langue, le débit et le compte. Le champ
  lui-même est sur `/recherche`, où il reçoit le curseur d'emblée : une
  recherche tient donc en un clic puis une frappe, depuis n'importe quel écran.

  Un champ de saisie avait d'abord été placé dans le bandeau, puis sur la ligne
  de navigation contextuelle. La preuve navigateur a montré les deux comme
  inutilisables : le bandeau porte déjà la langue, le débit, le compte et le
  thème, et la ligne contextuelle compte jusqu'à sept onglets selon le rôle. Le
  champ y tombait à quelques dizaines de pixels et tronquait la navigation.
  Une entrée de largeur fixe tient dans les deux cas, à tout rôle et à toute
  largeur d'écran.
- `infra/postgres/grant-web.psql` — droits du rôle applicatif.
  **À rejouer sur la base institutionnelle.**

### Expérience de lecture

- Une entrée de recherche visible partout ; sur l'écran de recherche, un champ
  large, déjà actif, avec un exemple de ce qu'on peut y mettre.
- `role="search"` et étiquette pour le lecteur d'écran ; `aria-current` sur
  l'entrée de recherche quand on y est et sur le filtre actif ; `aria-live="polite"` sur les résultats ; `enterKeyHint`
  « rechercher » sur mobile ; les résultats passent sur une colonne en dessous
  de 52 rem.
- Chaque résultat annonce sa nature, son établissement et sa date : on sait ce
  qu'on ouvre avant de cliquer.
- Aucun résultat mort : chaque lien mène à un écran existant, filtré sur la
  portée du résultat.

## Tests et commandes exécutés

| Commande | Résultat |
|---|---|
| `pnpm trace` | PASS |
| `pnpm test` | 53 PASS |
| `pnpm test:integration` | 7 PASS (PostgreSQL 18.7, UTF8) |
| `pnpm test:http` | voir le journal du lot |
| `pnpm build` | succès, route `/recherche` rendue |

Recette dédiée : `apps/web/test/fixtures/search.fixture.mjs`, neuf preuves —
pertinence, accents dans les deux sens et les deux formes Unicode, isolement
entre deux pays, respect de la permission par nature (un lecteur sans
`iam.read` ne voit aucune personne mais garde son catalogue), compteurs et
filtre, refus (401 sans session, 400 phrase trop longue, 400 nature inventée,
phrase vide tolérée), **concordance des deux fonctions de droits sur toutes les
portées et toutes les natures**, audit sans la phrase cherchée, lien profond
qui ouvre un écran réel, et emploi effectif de l'index.

## Sécurité et isolation

Le contrôle est en base, dans la fonction, et non dans l'écran. La phrase
cherchée n'est jamais écrite dans l'audit : elle peut porter le nom d'une
personne. Le plafond de cent résultats et la limite de saisie bornent le coût
d'une requête. Un lecteur sans aucune habilitation obtient zéro résultat, pas
une erreur qui révélerait l'existence d'un enregistrement.

## Correction incluse dans ce lot

`packages/db/test/postgres.test.mjs` maintenait **à la main** la liste des
fichiers de migration et s'était arrêté à `0041`. Les migrations `0042` et
`0043` faisaient donc échouer cinq sous-tests, et la CI de `master` était rouge
depuis plusieurs commits. La liste est désormais lue dans le répertoire des
migrations, seule source de vérité : le piège ne peut plus se refermer.
Les bases de test sont par ailleurs créées explicitement en UTF8, pour ne plus
dépendre de l'encodage du serveur hôte.

## Différences par rapport au TdR

Le TdR écrit « index tenu en base ». La lecture retenue est une interrogation
indexée des tables des modules, sans table d'index séparée : voir ADR-0019.
L'exigence fonctionnelle — retrouver sans connaître le chemin, filtré par
habilitation — est tenue.

## Non terminé

- Pagination au-delà de cent résultats : l'écran invite à préciser. À reprendre
  si l'usage réel le demande.
- Natures non encore couvertes : stages, candidatures, mémoires, projets
  doctoraux, factures. Elles s'ajoutent par une ligne dans `unoa.search_kind`
  et une branche, sans retouche applicative.

## Critère Done

Interface, API, base, migrations, droits, validation, états et erreurs, tests
positifs et négatifs, documentation, accessibilité, journal, preuve : présents.
L'exigence reste `EN_COURS` et non `VERIFIE` : conformément au critère de fini
du plan de finalisation, le passage en `VERIFIE` relève du lot D3, qui recette
tous les parcours par rôle et par région.
