# ADR-0019 — Recherche globale sans table d'index

Date : 6 décembre 2026. État : adoptée. Lot : A2.

## Contexte

Le cahier des charges demande une barre unique sur les cours, les formations,
les personnes, les documents, les décisions, les offres, les séances et les
entreprises, avec des « résultats filtrés par habilitation » et un « index tenu
en base ». Jusqu'ici la plateforme ne se parcourait que par son arborescence :
il fallait connaître le chemin d'un objet pour l'atteindre.

La difficulté n'est pas la pertinence textuelle, que PostgreSQL traite seul.
Elle est l'habilitation : la plateforme sert plusieurs établissements dans
plusieurs pays, et chaque module a sa propre permission de lecture, accordée par
portée, avec ou sans héritage aux portées filles, avec dates d'effet et
révocation.

## Options

### A. Table d'index alimentée par déclencheurs ou par la file durable

Une table `search_entry` portant le texte, la portée et la permission de chaque
objet, entretenue à chaque écriture.

Avantages : une seule table à interroger, coût de lecture constant, classement
global aisé.

Inconvénients, tous décisifs :

- **Seconde source de vérité.** Un résultat peut survivre à l'enregistrement
  supprimé, ou contredire un titre corrigé, pendant toute la fenêtre de
  resynchronisation.
- **Fuite d'habilitation.** Le pire cas : une habilitation retirée, mais la
  ligne d'index encore visible. La portée et la permission y sont recopiées ;
  toute recopie dérive.
- **Coût d'entretien.** Douze natures, quarante-trois migrations, des
  déclencheurs à écrire et à maintenir sur chaque table ; chaque lot futur
  devrait penser à alimenter l'index, et rien ne le rappellerait.

### B. Interrogation indexée des tables des modules — retenue

Une fonction `unoa.search_all` qui réunit par `UNION ALL` une branche par
nature. Chaque branche lit la table du module et réutilise **la permission de
lecture de ce module**. Chaque colonne cherchée porte un index d'expression GIN.

Avantages : aucune donnée recopiée, donc aucune dérive possible ; un résultat ne
peut ni survivre à l'enregistrement qu'il désigne, ni le contredire, ni se
montrer à qui n'y a plus droit ; aucun déclencheur ; une nature s'ajoute par une
ligne de table et une branche.

Inconvénient accepté : une recherche touche douze tables. Mesuré sur la recette,
avec index d'expression sur chacune, cela reste une opération indexée. Le volume
d'une université, même multi-pays, ne justifie pas de payer une seconde source
de vérité pour l'éviter.

### C. Moteur de recherche externe

Rejetée : un service de plus à exploiter, à sauvegarder et à sécuriser, et le
même problème de recopie d'habilitation que l'option A, aggravé par la sortie
des données hors de la base.

## Décision

Option B. Les natures sont déclarées dans `unoa.search_kind`, qui relie chaque
nature à sa permission. La fonction est SECURITY DEFINER, comme les autres
modèles de lecture : le rôle applicatif obtient l'exécution, jamais le SELECT
sur les tables.

## Conséquences

### L'invariant des deux fonctions de droits

`unoa.has_scope_permission(acteur, permission, ressource)` répond pour une
ressource connue, en remontant ses ascendants. La recherche a besoin de
l'inverse : les portées atteintes par un lecteur, pour les joindre aux tables.
D'où `unoa.readable_scopes(lecteur, permission)`, qui descend les habilitations
vers les portées.

Ce sont deux expressions de la **même** règle, lues dans deux sens. C'est
exactement le risque que le mandat interdit : deux logiques parallèles qui
dérivent. La parade est une assertion de la recette, exécutée à chaque
intégration :

> pour tout compte, toute portée et toute nature, les deux fonctions répondent
> la même chose.

Si un lot futur modifie les règles d'habilitation sans toucher aux deux, la
recette échoue et le nomme. Les trois formes d'habilitation — héritage aux
descendants, portée seule, habilitation expirée — sont couvertes.

### L'invariant des index

Une expression `unoa.searchable(...)` ne porte que sur les colonnes d'**une
seule** table et correspond exactement à un index déclaré. Une expression qui
croiserait deux tables ne serait jamais couverte par un index : la recherche
balaierait les tables en silence, et seule la charge le révélerait. La recette
vérifie le plan d'exécution.

### Repli des accents

`unoa.fold` décompose en Unicode puis retire les marques combinantes, au lieu de
traduire une liste de caractères écrite à la main. Une liste ne couvrirait ni la
forme décomposée — pourtant produite par plusieurs claviers et par certaines
chaînes d'import — ni les langues qu'un établissement ajoutera. La contrepartie
est que la base doit être en UTF8 : la migration l'exige explicitement, avec un
message lisible.

### Confidentialité

La phrase cherchée n'est pas journalisée. Elle peut porter le nom d'une
personne, et le journal d'audit est consultable par les administrateurs. Seul
l'acte de rechercher est tracé, sous `search.query`.
