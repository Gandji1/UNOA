# État actuel de UNOA — mis à jour le 3 décembre 2026

Source : `docs/MATRICE_EXIGENCES.csv` (533 exigences, 44 modules), `python automation/verifier_tracabilite.py`.

**Vérification du 3 décembre 2026** : unitaires 41/41 ; base 7/7 (36 migrations) ; recette complète 24/24 dont navigateur (accessibilité, clavier, mobile, réseau dégradé) ; CI verte sur les 8 derniers commits ; production : 71 écrans × 8 profils contrôlés un par un, 0 anomalie ; sous rafale de 71 écrans simultanés, 2 erreurs 500 intermittentes (INT-001, registre des blocages).

## 1. Synthèse

| Statut | Exigences | Sens |
|---|---:|---|
| VERIFIE | 0 | Aucune exigence n’est encore déclarée « vérifiée » : la recette navigateur complète, l’accessibilité et la sécurité outillée manquent pour atteindre la définition de Done. |
| EN_COURS | 338 | Implémenté (interface, API, base, droits, tests HTTP) mais sans toutes les preuves exigées. |
| NON_DEMARRE | 195 | Rien de livré. |

## 2. Modules livrés (EN_COURS, 32 modules)

Socle et administration : CORE, TEN, CFG, IAM, ORG, NOT, CMS (site public), ADM (admissions), SIS (scolarité), GOV (conseils).
Pédagogie : CAT (catalogue), LMS (cours), LIVE (séances en direct), TEA (enseignants), ASS (évaluations), GRD (notes et jurys).
Services : EXN (suivi des examens nationaux), FIN (finances, bac à sable), CRED (documents et vérification), SHORT (formations courtes).
Campus et insertion : MEM (mémoires), PHD (doctorat), ENT (entreprises), STG (stages), JOB (offres), CAR (compétences et portfolio), B2B (services aux entreprises).
Transverses partiels : A11Y, SEC, OPS.

Parcours réel en production : Bénin → Campus IA → Faculté de l’IA → 2 départements → 6 filières, 10 cours, 4 enseignants recrutés sur dossier.

## 3. Manques dans les modules commencés (48 exigences)

| Module | Manques principaux |
|---|---|
| CORE / OPS | observabilité, sauvegardes chiffrées et restauration prouvée, quotas, runbooks, SLO, charge, rétention, export total, CI bloquante |
| CFG | contraintes légales non dérogeables, instantané de configuration par transaction, moteur de règles déclaratif, rollback, export/import |
| IAM | récupération de compte, accès de secours (break-glass) |
| CMS | formulaire de renseignements anti-spam, actualités et événements, tarifs et calendrier publiés, SEO et plan du site, campagnes |
| LMS / A11Y | import de fichiers (PDF, DOCX…), hors-ligne, sous-titres, version texte téléchargeable, brouillons synchronisés |
| SEC | modèle de menaces, tests d’isolation dédiés, contrôle des fichiers, rotation des secrets, SAST/SCA/DAST, ASVS, revues d’accès, anti-fraude |
| TEN | mobilité et transfert entre territoires |

## 4. Modules non démarrés (14 modules)

| Phase | Modules |
|---|---|
| P5 | RND (recherche), LIB (bibliothèque), CAMP (vie universitaire), ALUM (anciens) |
| P6 | SUP (support), QMS (qualité), DPO (protection des données), ANA (statistiques), AI (assistants IA) |
| P1 | WF (moteur de circuits de validation), DOC (gestion documentaire), I18N (langues), INTG (intégrations), LAB (laboratoires virtuels) |

## 5. Blocages externes connus

- Visioconférence : fournisseur (Jitsi/JaaS) non configuré — séances planifiées, salle non ouverte.
- Paiement réel : aucun contrat prestataire — bac à sable uniquement.
- Publication des formations diplômantes : preuve d’habilitation officielle requise.
- Envoi réel de courriels et SMS : prestataire non contractualisé.

## 6. Ordre d’exécution retenu

Voir `docs/PLAN_FINALISATION.md` (lots 030 à 044).

### Historique

1. ~~Lots 025 MEM et 026 PHD~~ ; ~~027 ENT/STG~~ ; ~~028 JOB/CAR~~ (livrés).
2. P5 : B2B, RND, LIB.
3. Compléments des modules commencés (CMS, IAM, CFG, LMS/A11Y).
4. P6, puis P1 restants (WF, DOC, I18N, INTG, LAB).
5. P7 : recette navigateur complète, sécurité outillée, exploitation, passage des exigences en VERIFIE.
