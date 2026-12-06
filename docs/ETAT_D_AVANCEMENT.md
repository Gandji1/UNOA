# État du développement

## 19 novembre 2026

- Lot 001. Accueil et sondes web publiés et contrôlés sur `https://unoa-web.vercel.app`.
- Lot 002. Migrations PostgreSQL, structure des portées, droits par portée et journal d’audit. Recette PostgreSQL et publication de la version web depuis master.
- Lot 003. Connexion institutionnelle, session révocable et vérification HTTP des droits. L’entrée « Mon espace » indique l’état de connexion. Le fournisseur et la base institutionnels conditionnent son activation.

- Lot 004. Catalogue typé, consultation par portée et date, prévisualisation
  puis publication programmée avec contrôle par un autre compte. Voir
  [la fiche de lot](lots/LOT_004.md). Le studio s’ouvre avec les habilitations
  et la connexion institutionnelles.

- Lot 005. Registre territorial : natures de portée, hiérarchie déclarée en base,
  fuseaux, monnaies et formats régionaux vérifiés contre les référentiels du
  moteur, désignations traduites, fenêtres de présence et rattachements multiples
  des établissements. Voir [la fiche de lot](lots/LOT_005.md) et
  [l’ADR](ADR/0004-registre-territorial.md). Le studio des territoires s’ouvre
  avec les habilitations et la connexion institutionnelles.

## 20 novembre 2026

- Lot 006. Base `unoa` sur Neon à Francfort, PostgreSQL 18.7. Migrations
  0001 à 0005 et droits du rôle web vérifiés dans les branches `recette`
  et `production`. Production vierge. La connexion du rôle et le fournisseur
  d’identité sont à activer avant la validation applicative sur Neon.
  [Contrôles et limites de la recette](lots/LOT_006.md).

- Lot 007. Structures académiques et catalogue : composantes proposées puis
  validées par une autre personne, postes et nominations datés, capacités,
  fermeture, fusion et transfert avec filiation ; taxonomie libre, programmes,
  versions, périodes, UE, cours mutualisés, options, prérequis sans cycle,
  compétences, stages et mémoires, revue, publication immuable, équivalences,
  simulation et contrôle réglementaire avant candidatures. Catalogue public et
  organigramme public. [Fiche](lots/LOT_007.md), [ADR-0005](ADR/0005-structures-et-catalogue.md).

- Lot 008. Studio de cours (syllabus, modules, leçons vidéo/audio/pages/documents/activités, revue à trois
  attestations, versions immuables, variantes, export/import), offres par promotion, parcours séquentiel ou
  conditionnel, progression, notes, forum modéré, échéances, séances de visioconférence planifiées par
  l'enseignant avec lien signé, consentement d'enregistrement, présences, replays et notifications.
  [Fiche](lots/LOT_008.md). Fournisseur de visioconférence réel à contractualiser (EXT-004).

- Lot 009. Audit et restructuration du code ; aucun texte institutionnel dans le code ; sites publics
  par établissement résolus par nom d'hôte, textes versionnés et publiés par un tiers, données publiques
  isolées par site. [Fiche](lots/LOT_009.md), [architecture](ARCHITECTURE.md), [ADR-0006](ADR/0006-structure-et-sites.md).

- Lot 010. Admissions : campagnes par version publiée et autorisée, formulaire, pièces et grille définis
  sans code, espace candidat (brouillon, pièces contrôlées, complétude, accusé), instruction administrative
  et académique séparées, compléments historisés, convocations, décisions motivées, acceptation, recours
  tranché par un tiers, tableau de bord. [Fiche](lots/LOT_010.md). Antivirus, stockage objet et envoi
  courriel/SMS : EXT-004.

- Lot 011. Administration des accès : amorçage du premier administrateur, console `/administration`,
  rôles composés par l'administration, attributions justifiées, invitations, délégations, comptes,
  sessions et journal d'audit ; création de compte par site. [Fiche](lots/LOT_011.md),
  [ADR-0007](ADR/0007-administration-des-acces.md), [plan des lots](PLAN_DES_LOTS.md).

- Lot 012. File durable (outbox, worker, rejeu) et notifications multicanal : modèles par portée et
  langue, consentements, préférences, courriel/SMS par adaptateurs, preuve de livraison, export.
  [Fiche](lots/LOT_012.md), [ADR-0008](ADR/0008-file-durable-et-notifications.md), [audit des écarts](AUDIT_ECARTS.md).

- Lot 013. Recette navigateur et accessibilité : tous les écrans, trois formats, WCAG 2.2 AA sans violation,
  clavier, mobile, zoom 200 %, réseau dégradé. [Fiche](lots/LOT_013.md), [preuves](preuves/lot013/).

- Lot 014. Scolarité : matricule configurable, cohortes et groupes, inscription depuis l'admission acceptée,
  validation par un tiers, inscription pédagogique, statuts, historique, tableau de bord étudiant, export.
  [Fiche](lots/LOT_014.md).

## 6 décembre 2026

- **Correction de la chaîne d'intégration.** `packages/db/test/postgres.test.mjs`
  maintenait à la main la liste des fichiers de migration et s'était arrêté à
  `0041` : les migrations `0042` et `0043` faisaient échouer cinq sous-tests, et
  la CI de `master` était rouge depuis plusieurs commits. La liste est lue dans
  le répertoire des migrations. Les bases de test sont créées explicitement en
  UTF8, pour ne plus dépendre de l'encodage du serveur hôte.

- **Lot A2. Recherche globale** — première incomplétude transversale du
  [plan de finalisation](PLAN_FINALISATION.md) traitée (T2). Une barre unique
  dans l'en-tête de chaque écran, sur douze natures : formations, unités
  d'enseignement, cours, leçons, séances, structures, personnes, étudiants,
  documents délivrés, décisions, entreprises, offres. Les résultats sont filtrés
  par la permission de lecture propre à chaque module, en base. Aucune table
  d'index : la recherche lit les tables des modules, donc aucun résultat ne peut
  survivre à l'enregistrement qu'il désigne ni se montrer à qui n'y a plus
  droit. Repli des accents par normalisation Unicode, dans les deux sens et les
  deux formes. Voir [la fiche de lot](lots/A2_recherche.md) et
  [l'ADR-0019](ADR/0019-recherche-globale.md).

- **Lot A3. Documents officiels imprimables** — deuxième incomplétude
  transversale traitée (T3). Diplôme, attestation, procès-verbal de séance,
  convention de stage et reçu de paiement sortent d'une feuille commune :
  en-tête portant l'identité légale déclarée, sceau dessiné depuis les
  initiales, numéro, date, corps, signatures datées, QR et code de vérification,
  empreinte, mentions légales publiées par l'établissement, impression A4. Un
  registre décrit les natures d'actes : chacune déclare la permission qui l'ouvre
  et la requête qui la lit, et la personne dont l'acte est la pièce le lit sans
  habilitation. Le reçu en texte brut du module Finances a été supprimé au profit
  de ce registre : le fichier téléchargé et la feuille imprimable sont désormais
  le même acte. Voir [la fiche de lot](lots/A3_documents_officiels.md) et
  [l'ADR-0020](ADR/0020-actes-imprimables.md).

