# ADR 0020 — Une seule feuille pour tous les actes imprimables

- Statut : adopté
- Date : 2026-12-06
- Lot : A3 (écart T3 du plan de finalisation)

## Contexte

Les pièces officielles de la plateforme — diplôme et attestation du registre
CRED, procès-verbal de séance, convention de stage, reçu de paiement — étaient
rendues en texte brut : un `<pre>` dans un écran de travail, ou un fichier
`.txt` téléchargé. Les preuves existaient déjà (empreinte SHA-256, QR, code de
vérification, signatures datées) ; ce qui manquait était la pièce elle-même :
quelque chose qu'on imprime, qu'on remet et qu'on classe.

Trois logiques coexistaient de fait : la vue d'un document du registre, le reçu
en texte dans le module Finances avec sa propre règle d'accès, et rien du tout
pour les procès-verbaux et les conventions.

## Options

**A. Une page par type d'acte.** Chaque module rend sa pièce.
Rejetée : six mises en page à corriger séparément, six contrôles d'accès à
écrire, et la garantie qu'elles divergeront. C'est l'état dont on sort.

**B. Un composant de feuille et un registre de natures d'actes.** Retenue.
Le composant rend l'en-tête, le sceau, le titre, le corps, les signatures, les
preuves et les mentions. Le registre décrit, par nature, la permission qui
l'ouvre et la requête qui la lit. Une route unique, `/documents/acte`, les sert
toutes ; la vue d'un document du registre CRED utilise le même composant.

**C. Un générateur de PDF côté serveur.** Rejetée pour ce lot.
Elle ajoute une dépendance de rendu, une police à embarquer et une seconde
représentation à maintenir, alors que l'impression du navigateur produit déjà un
PDF fidèle à l'écran, avec le texte sélectionnable et les liens actifs. À
reconsidérer si un archivage PDF/A est exigé.

## Décision

Option B, avec quatre invariants.

### 1. Le contrôle d'accès vit dans le registre, pas dans la page

L'habilitation est vérifiée sur la portée que l'acte déclare, lue en base, et
jamais sur une portée fournie par l'appelant. La personne dont l'acte est la
pièce le lit sans habilitation : c'est la règle déjà appliquée aux documents du
registre (`own`), étendue au payeur d'un reçu et au stagiaire d'une convention.

### 2. Un acte illisible et un acte inexistant répondent la même chose

404 dans les deux cas. Le reçu répondait auparavant 403 quand il existait mais
n'était pas pour vous : ce code apprenait à un tiers qu'une pièce existait pour
quelqu'un d'autre. C'est un changement de comportement assumé, aligné sur la
recherche globale du lot A2.

### 3. Une seule source par acte

La suppression de `receiptDocument` est la part essentielle de cette décision.
Le fichier texte téléchargé est désormais composé du **même acte** que la feuille
imprimable, par `actToText`. Un reçu téléchargé ne peut donc pas dire autre
chose que le reçu affiché, et ses intitulés viennent du catalogue de langues
comme partout ailleurs.

En revanche l'empreinte ne change pas : le SHA-256 reste calculé sur le texte
canonique scellé au moment de l'encaissement. `actToText` est une présentation ;
hacher une présentation reviendrait à invalider tous les reçus déjà délivrés au
premier changement de libellé.

### 4. Rien d'écrit en dur, et rien d'interprété

La nature d'un acte est le libellé que l'établissement a donné à son type. Les
mentions légales viennent du site publié de la portée émettrice, dans sa langue
par défaut — pas de l'hôte consulté, car un acte n'est pas une page web. Le
sceau est dessiné en CSS depuis les initiales de l'établissement : aucune image
n'est à déposer pour qu'un acte soit présentable, et aucun sceau ne prétend à
une valeur juridique que seule une signature donne.

Le corps d'un acte rédigé par l'établissement est affiché tel quel : les lignes
vides séparent les paragraphes et une ligne « Intitulé : valeur » devient une
mention en regard de son intitulé, mais aucun balisage n'est interprété. Un
gabarit ne peut donc injecter ni mise en forme ni lien.

## Conséquences

- Ajouter un acte imprimable, c'est ajouter une ligne au registre : une
  permission et une requête. Pas une page, pas une feuille de style.
- Corriger la mise en page d'un acte les corrige tous.
- La pagination imprimée est laissée au navigateur. Les boîtes de marge CSS avec
  `counter(page)` ne sont pas gérées par Chromium ; un « page 1 sur 1 » faux sur
  un acte de quatre pages vaudrait moins que pas de numéro.
- Le changement 403 → 404 sur le reçu est visible d'une intégration qui testerait
  ce code. La recette le fixe explicitement pour qu'une régression se voie.
