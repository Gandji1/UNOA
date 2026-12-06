# Plan de finalisation de la plateforme UNOA

Établi le 4 décembre 2026. Remplace la version du 3 décembre.

Principe retenu par le propriétaire : **rien de partiel**. Un domaine n’est pas « commencé » puis laissé en l’état : il est livré entier, du premier écran à la dernière preuve, au niveau de ce que font les meilleures universités numériques. Ce document dit où nous en sommes réellement, ce qui manque, et dans quel ordre finir.

---

## 1. Critère de fini — opposable, sans exception

Un lot n’est déclaré fini que si **les douze points** sont vrais. Tant qu’un seul manque, le lot reste en cours et n’est pas annoncé comme livré.

| | Point | Vérification |
|---|---|---|
| 1 | **Parcours complet** : l’enchaînement métier va du début à la fin sans impasse ni écran mort | recette de bout en bout |
| 2 | **Tous les rôles concernés** ont leur écran : qui crée, qui décide, qui consulte, qui subit la décision | revue par rôle |
| 3 | **Interface, API, base, droits** cohérents ; aucune action sans contrôle côté serveur | revue de code et tests de refus |
| 4 | **Cas d’erreur et états vides** traités : première utilisation, zéro donnée, refus, conflit, panne | tests négatifs |
| 5 | **Deux langues** au moins (français, anglais) pour l’interface, les notifications et les contenus configurables | contrôle automatique des textes |
| 6 | **Accessibilité** : clavier, lecteur d’écran, contraste, zoom 200 %, mobile | recette navigateur et axe-core |
| 7 | **Faible connexion** : la page utile passe en réseau dégradé ; la saisie en cours n’est jamais perdue | recette réseau dégradé |
| 8 | **Recherche et navigation** : ce que le module produit est retrouvable sans connaître le chemin | recherche globale |
| 9 | **Sortie papier et export** : ce qui a valeur officielle s’imprime proprement ; les données de la personne s’exportent | contrôle du document produit |
| 10 | **Journal et audit** : toute décision est tracée, horodatée, attribuée | journal d’audit |
| 11 | **Tests positifs et négatifs** dans la recette, exécutés en intégration continue | CI verte |
| 12 | **Preuve en production** et documentation à jour (fiche de lot, matrice, journal) | lien vérifiable |

Conséquence sur la matrice : une exigence passe en `VERIFIE` **seulement** quand ces douze points sont vrais pour elle. Aujourd’hui aucune n’y est : c’est exact et assumé.

---

## 2. Où nous en sommes réellement

### 2.1 Chiffres

| | Valeur |
|---|---:|
| Exigences du cahier des charges | 533 |
| Programmées et testées (`EN_COURS`) | 343 |
| Non démarrées | 190 |
| **Vérifiées au sens du critère ci-dessus** | **0** |
| Écrans | 84 |
| Familles d’API | 31 |
| Migrations de base | 40 |
| Recettes de bout en bout | 28 |

### 2.2 Les 29 domaines livrés

Socle et administration : CORE, TEN, CFG, IAM, ORG, NOT, CMS, ADM, SIS, GOV.
Pédagogie : CAT, LMS, LIVE, TEA, ASS, GRD.
Services : EXN, FIN, CRED, SHORT.
Campus et insertion : MEM, PHD, ENT, STG, JOB, CAR, B2B.
Transverses partiels : A11Y, SEC, OPS.

### 2.3 Cinq incomplétudes transversales — elles abîment tout le reste

Constatées sur le code, avec leur preuve :

| | Constat | Preuve | Effet |
|---|---|---|---|
| T1 | **Interface monolingue.** 688 textes français écrits en dur dans les écrans. Seuls les messages de notification et le site public sont bilingues | relevé sur `apps/web/app` | Une université ouest-africaine ne peut pas accueillir un étudiant anglophone. Rédhibitoire pour une comparaison internationale |
| T2 | ~~**Aucune recherche globale.**~~ **Traitée par le lot A2** (6 décembre). On ne trouve un cours, une personne, un document ou une décision qu’en connaissant le chemin | aucune occurrence dans le code | Une plateforme de premier rang se parcourt par la recherche, pas par l’arborescence |
| T3 | ~~**Documents officiels en texte brut.**~~ **Traité par le lot A3** (6 décembre). Diplômes, procès-verbaux, conventions et reçus sortent d’une feuille commune : en-tête légal, sceau, QR, empreinte, signatures, mentions publiées, impression A4 | `credentials/store.ts` : `rendered` = titre + corps | Un diplôme doit être un document imprimable, scellé, avec QR et mise en page institutionnelle |
| T4 | **Rien hors ligne.** Pas d’application installable, pas de reprise après coupure, pas de brouillon synchronisé hors éditeur de leçon | aucun manifeste ni agent de service | Contraire au TDR §16.9 ; inutilisable dans les zones à connexion intermittente |
| T5 | **Tenue en charge non prouvée.** Sous rafale de 70 écrans simultanés, 2 réponses en erreur sur 71 | mesure du 3 décembre, registre des blocages INT-001 | Une ouverture publique est impossible tant que ce n’est pas corrigé et mesuré |

### 2.4 Huit domaines livrés mais incomplets

| Domaine | Ce qui manque |
|---|---|
| CMS site public | actualités et événements, formulaire de renseignements protégé, tarifs et calendrier publiés, référencement et plan du site, campagnes d’information |
| IAM comptes | récupération de compte, accès de secours tracé |
| CFG configuration | contraintes légales non dérogeables, instantané de configuration par transaction, règles déclaratives, retour arrière, import et export |
| A11Y accessibilité | sous-titres et transcription des médias, version texte téléchargeable d’un cours, adaptation du débit, brouillons synchronisés, reprise après reconnexion |
| LMS cours | importation de fichiers depuis d’autres plateformes, téléchargement permis et cache hors ligne |
| TEN territoires | mobilité et transfert d’un étudiant entre territoires |
| SEC sécurité | modèle de menaces, tests d’isolation dédiés, analyse automatique du code et des dépendances, contrôles OWASP, revues d’accès, anti-fraude |
| CORE / OPS exploitation | observabilité, sauvegarde chiffrée et restauration prouvée, quotas, seuils et alertes, test de charge, rétention et purge, export total, retour arrière, inventaire des dépendances |

### 2.5 Quatorze domaines absents

| Domaine | Attendu |
|---|---|
| LIB | bibliothèque : catalogue, licences, prêts numériques, dépôt institutionnel, embargos |
| RND | recherche : laboratoires, projets, budgets, publications, éthique, propriété intellectuelle |
| LAB | laboratoires virtuels et travaux pratiques à distance |
| CAMP | vie universitaire : associations, événements, logement, santé, sport |
| ALUM | anciens étudiants : annuaire, réseau, mécénat, suivi d’insertion |
| SUP | support : tickets, base de connaissance, délais de réponse |
| QMS | qualité : enquêtes, audits, plans correctifs, preuves |
| ANA | statistiques : tableaux de bord par région, réussite, insertion |
| DPO | protection des données : registre, demandes d’accès, rectification, effacement, violations |
| WF | circuits de validation configurables, branchés sur les admissions, contrats, stages et jurys |
| DOC | gestion documentaire : classement, versions, conservation, partage contrôlé |
| I18N | langues de l’interface et des contenus |
| INTG | intégrations : API publique documentée, événements sortants, imports et exports |
| AI | assistants encadrés : périmètre, consentement, traçabilité, contrôle humain |

---

## 3. Le plan — quatre paliers, aucun domaine laissé à moitié

Chaque palier se termine par un état de la plateforme présentable et utilisable. Les lots d’un palier peuvent être livrés l’un après l’autre, mais le palier n’est clos qu’une fois tous ses lots passés au critère de fini.

### Palier A — Mettre le livré au niveau (transversal)

Sans ce palier, les 29 domaines livrés restent « corrects » sans être au niveau international. C’est la priorité.

| Lot | Contenu | Touche |
|---|---|---|
| **A1 — Langues** | Toutes les phrases d’interface sorties du code vers un catalogue ; français et anglais complets ; choix de langue par personne et par établissement ; contenus déjà multilingues reliés (site, notifications, libellés de rôles, types de documents) ; contrôle automatique qui refuse un texte en dur | les 84 écrans |
| **A2 — Recherche globale** | Une barre unique : cours, formations, personnes (selon droits), documents, décisions, offres, séances, entreprises ; index tenu en base ; résultats filtrés par habilitation ; accès clavier | tous les modules |
| **A3 — Documents officiels** | Mise en page institutionnelle imprimable pour diplôme, attestation, relevé, procès-verbal, convention de stage et de partenariat, reçu : en-tête de l’établissement, sceau, QR de vérification, pagination, mentions légales ; archivage du document tel que délivré | CRED, GRD, GOV, STG, B2B, FIN |
| **A4 — Faible connexion et hors ligne** | Application installable, cours consultable hors connexion une fois ouvert, file d’envois différés, reprise après coupure sans doublon, brouillons synchronisés partout où l’on saisit | LMS, ASS, A11Y, tous les formulaires |
| **A5 — Tenue en charge** | Connexions à la base mutualisées, reprise sur erreur passagère, mesure de charge représentative publiée, correction de l’anomalie INT-001 | plateforme entière |
| **A6 — Finitions des domaines partiels** | Les manques listés en 2.4 pour CMS, IAM, CFG, A11Y, LMS, TEN | 8 domaines |

### Palier B — Compléter l’université

Chaque lot est un domaine entier, livré du premier écran à la preuve.

| Lot | Domaine |
|---|---|
| **B1** | Bibliothèque (LIB) : catalogue, métadonnées, abonnements et licences par établissement, consultation sous licence, prêts numériques, acquisitions, recherche avancée, dépôt institutionnel des mémoires, embargos, demandes aux bibliothécaires |
| **B2** | Recherche (RND) : laboratoires, équipes, appels à projets, budgets et jalons, livrables, financements, publications, éthique, conflits d’intérêts, propriété intellectuelle, archivage |
| **B3** | Laboratoires virtuels (LAB) : travaux pratiques à distance, environnements, jeux de données, rendus |
| **B4** | Vie universitaire (CAMP) et anciens (ALUM) |
| **B5** | Support (SUP) et protection des données (DPO) |
| **B6** | Qualité (QMS) et statistiques (ANA) |

### Palier C — Industrialiser

| Lot | Domaine |
|---|---|
| **C1** | Circuits de validation configurables (WF), branchés sur les admissions, les contrats, les stages et les jurys |
| **C2** | Gestion documentaire (DOC) : classement, versions, conservation, partage contrôlé |
| **C3** | Intégrations (INTG) : catalogue d’API publié, événements sortants, imports et exports de référentiels |
| **C4** | Assistants encadrés (AI) : périmètre déclaré, consentement, traçabilité, contrôle humain, fournisseur en bac à sable |

### Palier D — Durcir, exploiter, recevoir

| Lot | Contenu |
|---|---|
| **D1** | Sécurité (SEC) : modèle de menaces par module, tests d’isolation entre établissements et entre régions, contrôle des fichiers, analyse automatique du code, des dépendances et des secrets, contrôles OWASP, revues d’accès, anti-fraude sur notes, paiements et diplômes |
| **D2** | Exploitation (CORE/OPS) : observabilité, sauvegarde chiffrée, restauration prouvée par exercice, quotas, seuils et alertes, rétention et purge, export total, retour arrière, inventaire des dépendances et des licences, blocage du déploiement sur échec |
| **D3** | Recette complète : tous les parcours, par rôle et par région, sur deux régions fictives aux règles différentes ; accessibilité ; réseau dégradé ; passage des exigences en `VERIFIE` |
| **D4** | Réception : livrables du cahier des charges §21 (manuels administration, enseignant, étudiant, entreprise ; matrice d’habilitation ; dossier sécurité ; rapport de recette ; procédure de réversibilité), retrait des données de démonstration, remise des verrous de sécurité |

---

## 4. Règles de conduite pendant la finalisation

1. **Un lot à la fois, fini avant le suivant.** Pas d’ouverture d’un nouveau domaine tant que le précédent n’a pas passé les douze points.
2. **Aucun écran sans action réelle.** Pas de bouton décoratif, pas de page vide, pas de donnée fictive présentée comme réelle.
3. **Chaque livraison est poussée en production** et vérifiée en ligne, par rôle.
4. **Ce qui dépend d’un tiers est isolé** : l’adaptateur est écrit, testé en bac à sable, et la plateforme dit clairement à l’utilisateur ce qui attend une activation. Jamais de faux fonctionnement.
5. **La matrice, le journal et les fiches de lot sont tenus à jour** à chaque fin de lot : sans preuve, pas de livraison.

---

## 5. Ce qui dépend du propriétaire ou d’un tiers

Ces points n’empêchent aucun développement : la plateforme est livrée prête, inactive sur ces seuls points, et le dit à l’écran.

| Sujet | Action attendue | Bloque |
|---|---|---|
| Visioconférence | compte chez un fournisseur (domaine, identifiant, clé) | image et son des conférences |
| Paiements | contrat prestataire et clés | encaissement réel |
| Courriels et SMS | prestataire d’envoi, domaine expéditeur vérifié | notifications hors plateforme |
| Habilitations des formations | preuves officielles à saisir | publication des diplômes nationaux |
| Signataires et modèles de diplômes | désignation et validation juridique | délivrance officielle |
| Registre des entreprises | accès officiel | vérification automatique (contrôle humain en attendant) |
| Anti-plagiat | contrat outil | similarité automatique des mémoires |
| Bibliothèque | abonnements et licences éditeurs | consultation des ressources sous licence |
| Fournisseur d’IA | contrat et politique d’usage | assistants encadrés |
| Domaine, identité légale, marque | décision du propriétaire | mise en service publique |

---

## 6. Suivi

| Palier | Lots | État |
|---|---|---|
| A — mise à niveau du livré | A1 à A6 | A1 livré (langues) ; **A2 livré** (recherche globale, [fiche](lots/A2_recherche.md)) ; A3 à A6 à faire |
| B — compléter l’université | B1 à B6 | à faire |
| C — industrialiser | C1 à C4 | à faire |
| D — durcir et recevoir | D1 à D4 | à faire |

Déjà livrés avant ce plan : socle, pédagogie, évaluations, notes, finances, documents, formations courtes, mémoires, doctorat, entreprises, stages, offres, carrières, services aux entreprises, studio universitaire complet (médiathèque, éditeur, tableau de bord enseignant, salle de conférence, corrections multimédias, espace étudiant).
