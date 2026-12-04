# Audit du studio universitaire UNOA — 4 décembre 2026

Audit du code existant (`apps/web/lib/lms`, `apps/web/app/administration/cours`, `apps/web/app/enseignement`, `apps/web/app/apprendre`, `lib/live`, `lib/assessments`, migrations 0008, 0018, 0021) au regard de la demande de modernisation du studio et du TDR (§8 LMS et studio pédagogique, §9 évaluations, modules LMS, LIVE, ASS, A11Y).

## 1. Cartographie

### 1.1 Opérationnel (conservé tel quel)

| Fonction | Où |
|---|---|
| Cours du catalogue, versions datées, syllabus (objectifs, prérequis, méthodes, bibliographie, heures) | `lib/lms/studio.ts` |
| Modules et leçons (6 natures : page, vidéo, audio, document, lien, activité), accès libre ou séquentiel, leçon conditionnelle | migration 0008 |
| Validation par une autre personne avec trois attestations (discipline, pédagogie, droits), publication immuable | `transitionCourseVersion` |
| Variantes de langue, export et import JSON d’une version | idem |
| Offres de cours (promotions), membres, progression, notes personnelles, signets, forum | `lib/lms/offerings.ts`, `forum.ts` |
| Balisage sûr (titres, listes, gras, liens, images, encadrés) sans injection HTML | `packages/domain/src/learning.ts`, `lib/lms/markup.tsx` |
| Lecteur vidéo et audio : sous-titres WebVTT, chapitres cliquables, vitesse de lecture | `app/apprendre/[id]/lecon/[lessonId]/player.tsx` |
| Évaluations : 7 types de questions, tirage au sort, durée, aménagements, double correction, barème, intégrité, archive | `lib/assessments` |
| Séances en direct : planification, convocation, consentement d’enregistrement, présence, report, annulation | `lib/live` |
| Recrutement enseignant, contrats, affectations, obligations | `lib/teachers` |

### 1.2 Partiellement implémenté (à compléter)

| Fonction | Manque |
|---|---|
| Studio de contenu | Aucune importation de fichier : la leçon ne connaît qu’une adresse HTTPS externe. Ni médiathèque, ni aperçu, ni conservation de l’original |
| Édition des leçons | Création et suppression seulement : **aucune modification** d’une leçon existante, aucun déplacement (rang saisi à la main) |
| Tableau de bord enseignant | `/enseignement` traite la carrière (candidatures, contrats) ; il n’offre aucun accès aux cours, étudiants, copies à corriger, séances ou statistiques |
| Corrections | Correction écrite seulement ; pas de corrigé PDF, vidéo ou audio |
| Conférences | Planification et consentement présents ; salle intégrée, liste des participants, questions-réponses, modération et archive des enregistrements absents |
| Espace étudiant | Sommaire et progression présents ; pas de reprise « où j’en étais », pas de calendrier universitaire |

### 1.3 Absent

| Fonction | Conséquence |
|---|---|
| Médiathèque (PDF, Word, images, audio, vidéo, présentations) | L’enseignant doit héberger ses fichiers ailleurs |
| Extraction du contenu des documents Word | Le document reste opaque dans la plateforme |
| Formules scientifiques | Impossible d’écrire une fraction, une intégrale, une matrice |
| Galerie d’images défilantes | — |
| Sauvegarde automatique pendant la rédaction | Perte de saisie |
| Statistiques d’enseignement | — |

### 1.4 Décisions techniques

| Sujet | Décision | Raison |
|---|---|---|
| Stockage des fichiers | Base PostgreSQL (`bytea`), comme les pièces de candidature, mémoires et rapports de stage déjà en place | Aucun service externe à contractualiser ; sauvegarde et restauration communes ; quota par établissement |
| Formules | Convertisseur TeX → MathML écrit dans `@unoa/domain` | MathML est lu nativement par les navigateurs et par les lecteurs d’écran ; aucune dépendance, fonctionne hors ligne, aucun script côté navigateur |
| Word (.docx) | Lecture du format par la plateforme (décompression ZIP de la bibliothèque standard de Node, analyse du XML) | Dépendance zéro ; titres, listes, gras, italique et tableaux conservés |
| PDF | Affichage intégré du document d’origine et téléchargement | L’extraction fiable du texte d’un PDF exige une bibliothèque lourde ; l’affichage natif rend le contenu lisible sans perte de mise en forme |
| Visioconférence | Fournisseur compatible Jitsi déjà interfacé (jeton signé court) ; salle, participants et questions gérés par la plateforme | Pas de serveur média à écrire ; le contrôle d’accès reste côté UNOA. Reste `BLOCKED_EXTERNAL` : compte du fournisseur |

## 2. Suite donnée

- **Lot 030** — médiathèque et éditeur : importation de fichiers, extraction Word, affichage PDF, galeries, formules scientifiques, modification et déplacement des leçons, sauvegarde automatique.
- **Lot 031** — studio enseignant : tableau de bord, création de cours par l’enseignant soumise au chef de département, statistiques, corrections multimédias.
- **Lot 032** — conférences : salle intégrée, participants, questions-réponses, modération, archive des enregistrements, calendrier étudiant.

Le reste du plan de finalisation (`docs/PLAN_FINALISATION.md`) est décalé de trois numéros.
