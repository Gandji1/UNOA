# Plan de finalisation UNOA — établi le 3 décembre 2026

Sources : TDR §2.3 (« terminé signifie démontré »), §21 (livrables et critères de réception), §22 (prérequis externes), §23 (ordre par dépendances), catalogue §26 ; `docs/MATRICE_EXIGENCES.csv`.

## 1. Point de départ

| | Exigences |
|---|---:|
| Total | 533 |
| Implémentées, preuves incomplètes (`EN_COURS`) | 328 |
| Non démarrées | 205 |
| Vérifiées | 0 |

Non démarrées par module : INTG 13 · ANA 12 · QMS 12 · AI 11 · LAB 11 · OPS 11 · WF 11 · B2B 10 · CAMP 10 · DOC 10 · DPO 10 · I18N 10 · LIB 10 · RND 10 · SEC 10 · SUP 10 · ALUM 8 · A11Y 6 · CFG 6 · CMS 5 · CORE 4 · IAM 2 · LMS 2 · TEN 1.

## 2. Étapes restantes (lots)

Chaque lot suit la boucle de CLAUDE.md : fiche → tests positifs et négatifs → code → recette → matrice, journal, ADR → déploiement vérifié.

### Phase F0 — Studio universitaire (demande du 4 décembre 2026, livrée)

| Lot | Contenu | État |
|---|---|---|
| 030 | Médiathèque, documents Word et PDF, formules scientifiques, galeries, éditeur avec aperçu et sauvegarde automatique, modification et déplacement des leçons | livré |
| 031 | Tableau de bord enseignant, liste de classe, proposition de cours au chef de département | livré |
| 032 | Salle de conférence intégrée : salle d’attente, parole, questions, modération, archives | livré |
| 033 | Corrections multimédias et natures d’épreuves universitaires | livré |
| 034 | Espace étudiant : tableau de bord, reprise du cours, calendrier et fichier d’agenda | livré |

### Phase F1 — Campus et recherche (fin du lot TDR 5)
| Lot | Contenu | Exigences |
|---|---|---|
| 029 | Entreprises clientes : demandes sur mesure, propositions et devis, groupes sponsorisés, suivi par l’entreprise, projets d’innovation, conventions de recherche appliquée, mécénat et bourses, forums et stands virtuels, facturation liée au contrat, impact | B2B 001–010 |
| 030 | Recherche : laboratoires, chercheurs, appels à projets, budgets, jalons, livrables, financements, publications, éthique, conflits d’intérêts et propriété intellectuelle, accès aux données, archivage et embargo | RND 001–010 |
| 031 | Bibliothèque : catalogue, métadonnées, abonnements et licences par établissement, consultation sous licence, prêts numériques, acquisitions, recherche avancée, dépôt institutionnel des mémoires et thèses, embargos, demandes aux bibliothécaires | LIB 001–010 |
| 032 | Vie universitaire et anciens étudiants | CAMP 001–010, ALUM 001–008 |

### Phase F2 — Services, qualité et pilotage (lot TDR 6)
| Lot | Contenu | Exigences |
|---|---|---|
| 033 | Support (tickets, base de connaissance, délais) et protection des données (registre, demandes d’accès, rectification, effacement, consentements, violations) | SUP, DPO |
| 034 | Qualité (enquêtes, audits, plans correctifs, preuves) et statistiques (tableaux de bord par région, insertion, réussite) | QMS, ANA |
| 035 | Assistants IA encadrés : périmètre, consentement, traçabilité, contrôle humain, fournisseur en bac à sable | AI |

### Phase F3 — Socle restant (lot TDR 1, à rattraper)
| Lot | Contenu | Exigences |
|---|---|---|
| 036 | Moteur de circuits de validation configurables, branché sur admissions, contrats, stages et jurys | WF |
| 037 | Gestion documentaire (classement, versions, conservation, partage contrôlé) | DOC |
| 038 | Langues de l’interface et des contenus | I18N |
| 039 | Intégrations (API publique documentée, webhooks, imports/exports) et laboratoires virtuels | INTG, LAB |

### Phase F4 — Compléments des modules livrés
| Lot | Contenu | Exigences |
|---|---|---|
| 040 | Site : formulaire anti-spam, actualités, tarifs et calendrier publiés, SEO et plan du site, campagnes ; comptes : récupération, accès de secours ; configuration : règles non dérogeables, instantanés, règles déclaratives, retour arrière, import/export ; mobilité entre territoires ; cours : import de fichiers, hors-ligne, sous-titres, version texte, brouillons synchronisés | CMS, IAM, CFG, TEN, LMS, A11Y |

### Phase F5 — Sécurité et exploitation
| Lot | Contenu | Exigences |
|---|---|---|
| 041 | Modèle de menaces par module, tests d’isolation inter-entités et inter-régions dédiés, contrôle des fichiers, analyses SAST/SCA/secrets en CI, contrôles OWASP ASVS, revues d’accès, anti-fraude notes/paiements/diplômes | SEC |
| 042 | Observabilité, sauvegardes chiffrées et restauration prouvée, quotas, SLO et alertes, test de charge, rétention et purge, export total, retour arrière, inventaire des dépendances et licences, CI bloquante, versions et changelog | CORE, OPS |

### Phase F6 — Recette de la version complète (lot TDR 7)
| Lot | Contenu |
|---|---|
| 043 | Recette navigateur par rôle et par région (deux régions fictives aux règles différentes), accessibilité WCAG 2.2 AA, réseau dégradé ; passage des exigences prouvées en `VERIFIE` |
| 044 | Livrables §21 : catalogue OpenAPI, manuels (administration et configuration régionale, enseignant, étudiant, entreprise), matrice d’habilitation, dossier sécurité, rapport de recette, procédure de réversibilité ; remise des verrous de sécurité (fin du mode développement) sur décision du propriétaire |

## 3. Portes de sortie (TDR §21)

La plateforme ne sera dite « prête » que si :
1. aucune exigence `MUST` n’est non testée (`python automation/verifier_tracabilite.py --gate-release` en succès) ;
2. aucune faille critique ou haute n’est ouverte sans décision formelle ;
3. aucune migration destructrice non approuvée ;
4. aucune erreur ouverte sur paiements, notes ou diplômes ;
5. aucune donnée de démonstration en production (la démonstration Campus IA sera retirée ou isolée) ;
6. documents officiels verrouillés sans habilitation ;
7. aucun parcours en régression ;
8. documentation à jour ;
9. mode développement désactivé (mots de passe forts, verrouillage, MFA des rôles sensibles).

## 4. Actions qui dépendent du propriétaire ou de tiers (`BLOCKED_EXTERNAL`)

Le logiciel sera livré avec adaptateurs, paramètres vides et tests en bac à sable ; l’activation réelle attend :

| Sujet | Action attendue |
|---|---|
| Visioconférence | compte Jitsi as a Service (ou serveur Jitsi) : domaine, identifiant d’application, clé |
| Paiements | contrat avec un prestataire (mobile money, carte) et ses clés |
| Courriels et SMS | prestataire d’envoi et domaine expéditeur vérifié |
| Formations diplômantes | preuves d’habilitation officielles à saisir |
| Diplômes | signataires habilités, modèles validés juridiquement |
| Registre des entreprises | accès à un registre officiel (sinon contrôle documentaire humain) |
| Similarité des mémoires | outil anti-plagiat sous contrat |
| Assistants IA | fournisseur, contrat et politique d’usage |
| Domaine, identité légale, marque | décision du propriétaire |
| Bibliothèque | abonnements et licences des éditeurs |

## 5. Suivi

Ce plan est mis à jour à la fin de chaque lot (cases ci-dessous) et dans `docs/PLAN_DES_LOTS.md`.

Studio universitaire (demande du 4 décembre) :
- [x] 030 médiathèque et éditeur · [x] 031 studio enseignant · [x] 032 salle de conférence · [x] 033 corrections multimédias · [x] 034 espace étudiant

Suite du plan (les numéros suivent la livraison du studio) :
- [x] 029 B2B · [ ] RND recherche · [ ] LIB bibliothèque · [ ] CAMP vie universitaire et ALUM anciens
- [ ] SUP support et DPO données · [ ] QMS qualité et ANA statistiques · [ ] AI assistants encadrés
- [ ] WF circuits de validation · [ ] DOC gestion documentaire · [ ] I18N langues · [ ] INTG intégrations et LAB laboratoires
- [ ] Compléments des modules livrés (site, comptes, configuration, hors-ligne)
- [ ] SEC sécurité outillée · [ ] CORE/OPS exploitation et tenue en charge
- [ ] Recette complète par rôle et par région · [ ] Livrables et réception
