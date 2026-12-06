# CONTRÔLE D'ACCÈS — RBAC + ABAC + PORTÉES

## 1. Philosophie

Les personnes peuvent être simultanément étudiant, enseignant, chercheur, membre de jury ou recruteur ; un rôle n'est pas un compte. Une action est autorisée **uniquement si** l'identité est vérifiée, une permission explicite existe, le contexte et la portée sont valides, le statut de la ressource permet la transition, l'accès n'enfreint pas une politique supérieure et aucun verrou légal ne l'empêche. **Refus par défaut.** Chaque permission métier doit être vérifiée dans l'API, pas seulement cachée dans les menus.

```pseudo
allow(actor, action, resource, context):
  if !authenticated(actor): deny
  if !mfaSatisfiedFor(action, actor): deny
  if !activeGrant(actor,action,resource.scope,now): deny
  if !relationshipAllowed(actor,resource,action): deny
  if !resourceStateAllows(resource,action): deny
  if conflictsWithDutySegregation(actor,action,resource): deny
  if violatesLegalOrSecurityPolicy(action,resource,context): deny
  recordDecisionForSensitiveAction()
  allow
```

## 2. Permissions atomiques

Préfixes stables `scope.view/manage`, `config.read/propose/approve/publish`, `institution.manage`, `program.draft/review/approve/publish`, `application.create/review/decide`, `enrollment.manage`, `course.author/review/publish`, `assessment.author/grade`, `grade.propose/moderate/validate/publish`, `jury.convene/deliberate/sign`, `payment.view/record/refund`, `credential.request/issue/revoke`, `company.verify`, `opportunity.post/moderate/apply`, `internship.supervise/validate`, `thesis.supervise/defend`, `research.manage`, `qms.audit`, `analytics.view/export`, `role.assign`, `audit.view`, `support.manage`, `ai.admin`.

L'agent doit documenter les permissions **par endpoint et par transition** dans OpenAPI et générer les tests d'accès en fonction de cette matrice.

## 3. Matrice de principe

Légende : `R` lecture propre/périmètre ; `C` créer/agir ; `V` valider ; `A` administrer limité ; `–` refus. Un symbole n'autorise pas les cas non prévus par l'attribution précise de permission.

| Profil | Dossier étudiant | Cours | Notes | Programme | Finances | Titres | Offres entreprise | Recherche | Configuration |
|---|---|---|---|---|---|---|---|---|---|
| Visiteur | – | Public | – | Public | – | Vérification minimale | Offres publiques | Publications publiques | – |
| Candidat | R/C candidature | – | – | Public | R propre | – | – | – | Préférences |
| Étudiant | R propre | R inscrit, devoirs | R propre publiées | R, choix autorisé | R propres | R propres | R/C candidatures | Selon affectation | Préférences |
| Alumni | R historique limité | R droit conservé | R documents autorisés | Public | R archives propres | R propres | R/C | Selon rôle | Préférences |
| Enseignant | R étudiants affectés minimum | C/A affectés | C proposer pour cours | R maquette ; C proposition | R prestations propres | – | R public | C si chercheur | – |
| Responsable programme | R inscrits propres | V revue/affectation | V selon mandat | C/V périmètre | – | Proposer | R stages | R lié | Config acad. permises |
| Scolarité | C dossiers autorisés | R planning | R résultats publiés | R | R état administratif minimal | C demande de documents | R stages | – | Config procédure si mandat |
| Admissions | C candidatures | – | – | R | R frais dossier minimisés | – | – | – | Formulaires admission selon mandat |
| Finances | R identité de facture minimal | – | – | R barème coût | C/A périmètre | R reçus | R facturation B2B | R budget si mandat | Tarifs avec approbation |
| Jury | R dossiers nécessaires | R pièces nécessaires | V décisions de jury | R règlements | – | Avis autorisé | – | V soutenance si jury | – |
| Qualité/Audit | R preuves minimisées | R syllabus et preuves | R agrégats ou cas autorisés | R et audit | R agrégats | R registre vérification | R qualité | R preuves | R auditée |
| Entreprise vérifiée | – | – | – | Public | R propres factures | Vérification publique minimale | C/A propres ; R candidats consentants | C projet partenaire | R profil entreprise |
| Maître de stage | R stagiaire affecté limité | – | C évaluation stage | R objectifs stage | – | – | R propre | – | – |
| Doctorant | R propre | R cours affectés | R propre | R doctorat | R propre | R propre | R/C | C recherche propre | Préférences |
| Directeur de recherche | R doctorants affectés limité | R | C avis | R politique | – | – | – | C/V encadrement | – |
| Admin institutionnel | A selon mandat | A habilitations | Administrer workflow sans changer note | A création | A paramètres, pas solde arbitraire | Gérer modèles, **pas contourner habilitation** | A partenaires | A | A de sa portée |
| Admin plateforme | Métadonnées de diagnostic, pas dossiers libres | Ops technique | – | Paramétrage moteur | – | **Jamais émission hors droit** | – | – | A technique avec audit |

## 4. Séparation des tâches (SoD)

- Auteur du cours ≠ unique approbateur final de son propre cours lorsque revue indépendante requise.
- Candidat enseignant ≠ évaluateur de sa candidature.
- Enseignant correcteur ≠ personne pouvant effacer l'historique des notes.
- Gestionnaire de facturation ≠ seul approbateur du remboursement élevé ; seuils configurés.
- Agent chargé de saisir un diplôme ≠ autorité juridique d'émission.
- Membre de jury en conflit déclaré ≠ participant à la décision sur le dossier concerné.
- Admin technique ≠ signataire de diplômes, décideur d'admission ou auteur des politiques réglementaires.

## 5. Tests droits obligatoires

Pour **chaque** API de lecture, création, modification, transition et téléchargement : anonyme → refus ; rôle erroné → refus ; bon rôle autre portée → refus ; bon rôle ancienne date/mandat révoqué → refus ; relation personnelle absente → refus ; bon rôle et relation active → succès ; audit correct. Tester BOLA par substitution d'ID, filtrage des exports, pièces sensibles, URLs signées expirées, SSRF sur liens fournis, affichage côté client. Tester changement de rôle pendant session et cache invalidé.

## Registre territorial (lot 005)

`territory.read`, `territory.write` et `territory.define` sont distinctes.
La lecture donne accès à la portée et à ses portées filles visibles, jamais aux
portées sœurs. L'écriture couvre la création d'une portée fille, la modification
des attributs régionaux, les désignations traduites et les rattachements ; elle
est vérifiée sur la portée mère pour une création et sur la portée elle-même pour
une modification. Un rattachement exige en outre la lecture de la portée visée,
afin qu'aucun établissement ne revendique un territoire qu'il ne voit pas. La
définition d'un type de portée et d'une règle de hiérarchie n'est possible qu'à la
racine de la plateforme.

## Recherche globale (lot A2)

La recherche n'introduit **aucune** permission nouvelle. Chaque nature de
résultat est gouvernée par la permission de lecture du module dont elle vient,
déclarée dans la table `unoa.search_kind` :

| Nature | Permission exigée |
|---|---|
| Formations, unités d'enseignement | `catalog.read` |
| Cours, leçons, séances | `lms.read` |
| Structures | `org.read` |
| Personnes | `iam.read` |
| Étudiants | `sis.read` |
| Documents délivrés | `cred.read` |
| Décisions | `gov.read` |
| Entreprises | `ent.read` |
| Offres | `tea.read` |

La permission est vérifiée en base, sur la portée de chaque résultat, par la
fonction `unoa.search_all`. Un lecteur qui perd une habilitation cesse
immédiatement de voir les résultats correspondants : il n'existe aucune table
d'index où la décision aurait pu être recopiée.

Une personne est visible du lecteur qui détient `iam.read` sur une portée où
cette personne possède une habilitation — la même règle que la console des
accès. Un lecteur sans aucune habilitation obtient zéro résultat, et non une
erreur qui révélerait l'existence d'un enregistrement.

La recherche est tracée sous `search.query`, et un refus sous `search.access`.
La phrase cherchée n'est jamais journalisée : elle peut porter le nom d'une
personne.

## Actes imprimables (lot A3)

| Acte | Route | Permission | Lecture sans habilitation |
|---|---|---|---|
| Document du registre | `/documents/voir?id=` | `cred.read` sur la portée émettrice | son titulaire |
| Procès-verbal de séance | `/documents/acte?nature=pv` | `gov.read` sur la portée de la séance | — |
| Convention de stage | `/documents/acte?nature=convention` | `stg.read` sur la portée du stage | le stagiaire |
| Reçu de paiement | `/documents/acte?nature=recu` | `fin.read` sur l'établissement | le payeur |

L'habilitation est vérifiée sur la portée que l'acte déclare, lue en base, jamais
sur une portée fournie par l'appelant. Un acte illisible et un acte inexistant
répondent tous deux 404 : un code distinct apprendrait à un tiers qu'une pièce
existe pour quelqu'un d'autre. Un procès-verbal non signé et une convention non
scellée ne sont pas des actes et ne se servent pas.
