# caisse-sage-api

API de l'application de caisse connectée à Sage 100c. Elle couvre les **étapes 2 à 5** du planning du cahier des charges :

- **Étape 2, le socle :** AdonisJS 6, PostgreSQL, connexion par jeton, rôles, journal d'audit et synchronisation des référentiels depuis la copie de Sage.
- **Étape 3, saisie et journées :** règlements clients et fournisseurs, entrées et sorties, ouverture, clôture avec comptage, réouverture et validation.
- **Étape 4, rapports :** journal de caisse, récapitulatifs (par nature, mode, jour, caissier, tiers ou compte), impression PDF et export Excel.
- **Étape 5, transfert et comptabilisation :** connecteur Sage construit d'après les captures (`docs/captures-sage.md`), anti-doublon, numérotation, rapprochement, tests de comparaison et test de numérotation en concurrence.

L'écriture dans Sage est **désactivée par défaut** (`SAGE_ECRITURE_ACTIVE=false`). Elle ne s'active que sur la **copie** de la base, après la revue des captures.

## Installation

Il faut Node.js 20.6 ou plus récent, PostgreSQL 14 ou plus récent, et un accès réseau à la copie SQL Server de Sage.

```bash
npm install
cp .env.example .env
node ace generate:key           # remplit APP_KEY dans .env
# créer la base PostgreSQL :  createdb caisse   (utilisateur et mot de passe comme dans .env)
node ace migration:run
node ace db:seed                # crée l'administrateur « admin » / « ChangezMoi2026! »
node ace sage:sync              # copie caisses, caissiers, tiers, comptes, journaux, modes de règlement
npm run dev                     # http://localhost:3333
npm test                        # tests des règles métier
```

Pour la connexion à Sage, il faut un utilisateur SQL **en lecture seule** sur la **copie** (rôle `db_datareader`), jamais sur la base de production. L'étape 5 utilise un **second** utilisateur, qui a le droit d'écrire (`SAGE_ECRITURE_USER` : `db_datareader`, `db_datawriter` et `EXECUTE`), sur la copie seulement.

## Organisation du code

| Dossier | Contenu |
|---|---|
| `app/domain/` | Règles métier pures, sans AdonisJS, testées seules : saisie, solde, clôture, droits, billetage FCFA, synchronisation, **rapports**, **ligne F_CREGLEMENT**, **comparaison**, **rapprochement** |
| `app/services/` | `journee_service` (ouvrir, clôturer, rouvrir, valider), `operation_service` (créer, modifier, annuler), `audit_service`, `rapport_service` |
| `app/services/exports/` | `pdf.ts` (pdf-lib) et `xlsx.ts` (classeur Excel écrit sans dépendance) |
| `app/services/sage/` | **Toutes** les requêtes vers Sage : référentiels, synchronisation, `connecteur.ts` (écriture), transfert, rapprochement, comparaison, test de numérotation |
| `config/sage.ts` | Paramètres du connecteur, chacun relié à une fiche de capture |
| `docs/captures-sage.md` | Ce que montre chaque capture Profiler, les tables touchées et comment la refaire |
| `app/controllers/` | Les routes HTTP, voir `start/routes.ts` |
| `config/caisse.ts` | Paramètres métier : comptes autorisés par nature, justificatif obligatoire, plafond, fuseau horaire |
| `database/migrations/` | Le schéma PostgreSQL |

## Règles appliquées

- **Ouverture.** Une seule journée ouverte par caisse. Une contrainte unique dans la base le garantit aussi. Le fond est **repris du comptage de la dernière clôture**. Seule la toute première ouverture demande un fond, et c'est le responsable qui le saisit.
- **Saisie.** Elle n'est possible que dans une journée ouverte :
  - Pour un règlement, il faut un client ou un fournisseur actif, et le compte ne se choisit pas.
  - Pour une entrée ou une sortie, il faut un compte autorisé pour la nature (`config/caisse.ts`) et le paiement se fait toujours en espèces.
  - Une dépense exige la photo du justificatif.
- **Numéro de pièce.** Il suit sans trou pour chaque caisse. Un verrou sur la ligne de la caisse empêche deux saisies de prendre le même numéro, sur le même principe que le compteur de `P_COLREGLEMENT`.
- **Jamais d'effacement.** Une opération en brouillon se modifie. Sinon, on l'annule par une **opération inverse datée du jour**, avec un motif. Les captures ont montré que Sage, lui, efface : l'application est plus stricte que Sage sur ce point.
- **Clôture.** On compte les billets et les pièces FCFA. Le théorique vaut fond + entrées − sorties, en espèces uniquement. Un écart exige un commentaire.
- **Validation.** Elle est réservée au responsable. La journée est verrouillée et ses opérations passent de « brouillon » à « validée ». Le responsable peut rouvrir une journée clôturée et pas encore validée, avec un motif, si aucune journée plus récente n'existe.
- **Audit.** Chaque action écrit une ligne avec l'état avant et après, dans la même transaction que l'action. Un trigger PostgreSQL interdit de modifier ou d'effacer le journal d'audit.
- **Statuts.** Une opération passe par brouillon, validée, transférée, puis comptabilisée. « Transférée » est posé par le connecteur, « comptabilisée » par le rapprochement.
- **Libellé.** 35 caractères au plus : c'est la taille de `RG_Libelle` dans Sage.

## Étape 4 — Rapports

| Route | Contenu |
|---|---|
| `GET /api/rapports/journal?du=&au=[&caisseId=]` | Journal de caisse : une section par journée, le solde espèces après chaque opération, théorique, comptage, écart |
| `GET /api/rapports/recapitulatif?du=&au=&axe=nature\|mode\|jour\|caissier\|compte` | Totaux regroupés ; une annulation compte dans le groupe de l'opération annulée, en sens inverse |

Ajouter `&format=pdf` ou `&format=xlsx` pour télécharger le fichier. La période ne dépasse pas un an. Un caissier ne voit que sa caisse. Le nom imprimé en tête vient de `SOCIETE`.

## Étape 5 — Transfert vers Sage et comptabilisation

### Ce que fait le connecteur

Pour chaque opération d'une journée **validée** (`app/services/sage/connecteur.ts`) :

1. il verrouille la table et calcule `RG_No = MAX(RG_No) + 1` avec `WITH (UPDLOCK, TABLOCK)`, comme Sage ;
2. il cherche le **marqueur** `CS<caisse>-<numéro>` dans `RG_Reference`. Si la ligne existe déjà, elle est rattachée sans nouvelle écriture : relancer un transfert interrompu ne crée jamais de doublon ;
3. il lit le prochain numéro de pièce dans `P_COLREGLEMENT.CR_Numero01` ;
4. il insère la ligne de 43 colonnes construite par `app/domain/sage_creglement.ts` ;
5. il augmente le compteur, valide la transaction, puis appelle `CB_Notify` pour rafraîchir les postes Sage ouverts.

La ligne est écrite avec `RG_Valide = 0` et sans sceau `cbHash`. La capture de clôture (S9b_cloture3) montre que la **clôture Sage** valide elle-même ces règlements et pose leur sceau. La clôture et la mise à jour comptable restent donc faites **dans Sage**.

| Nature | RG_Type | RG_TypeReg | CG_Num | CG_NumCont |
|---|---|---|---|---|
| Règlement client | 0 | 0 | compte collectif du client | NULL |
| Règlement fournisseur | 1 | 0 | compte collectif du fournisseur | NULL |
| Entrée | 2 | 5 | compte choisi | compte du journal de caisse |
| Sortie | 2 | 4 | compte choisi | compte du journal de caisse |

Une annulation part avec le même type de ligne et un **montant négatif**.

### Routes

| Route | Rôle |
|---|---|
| `GET /api/sage/etat` | Écriture active ou non, nombre et montant des opérations en attente |
| `GET /api/sage/a-transferer` | Opérations prêtes |
| `POST /api/sage/transferts` | Lance un lot (comptable, admin) |
| `GET /api/sage/transferts[/:id]` | Historique des lots, avec le résultat de chaque opération |
| `POST /api/sage/rapprochements` | Rapprochement application ↔ `F_CREGLEMENT` ↔ `F_ECRITUREC` |
| `GET /api/sage/rapprochements[/:id]` | Historique |
| `GET /api/sage/comparaison?reference=&obtenu=` ou `?operation=` | Test de comparaison (comptable, admin) |

### Commandes

```bash
node ace sage:transferer --simulation             # montre ce qui partirait, n'écrit rien
node ace sage:transferer [--caisse=1] [--du=2026-11-30] [--au=2026-11-30]
node ace sage:rapprocher --du=2026-11-01 --au=2026-11-30
node ace sage:comparer --reference=<cbMarq Sage> --obtenu=<cbMarq application>
node ace sage:comparer --operation=<id>
node ace sage:test-numerotation --confirmer --nombre=20 --nettoyer
```

### Tests de fin d'étape (sur la copie)

**Fin d'étape : « toutes les comparaisons sont identiques, hors différences attendues ».**

1. **Tests automatiques.** `npm test` compare les lignes construites par l'application à celles relevées dans les captures du 09/11 (sortie) et du 13/11 (chèque). Seules diffèrent les colonnes listées dans `DIFFERENCES_ATTENDUES` (`app/domain/comparaison.ts`), chacune avec sa raison.
2. **Comparaison réelle**, pour chaque nature d'opération :
   - saisir l'opération dans Sage et noter son n° de pièce ;
   - saisir la même dans l'application, valider la journée, transférer ;
   - lancer `sage:comparer --reference=… --obtenu=…` (les cbMarq se lisent dans l'écran Transfert et dans Sage). Le résultat doit être « Identiques, hors différences attendues ».
3. **Relecture** : `sage:comparer --operation=<id>` vérifie que la ligne en base est bien celle que le connecteur a écrite.
4. **Numérotation en concurrence** : `sage:test-numerotation --confirmer --nombre=20` écrit 20 lignes en même temps et vérifie qu'il n'y a ni doublon ni trou dans `RG_No` et les pièces. Faire aussi un essai **avec un poste Sage** qui saisit des règlements pendant le transfert, puis contrôler la suite des pièces dans Sage.
5. **Clôture puis mise à jour comptable dans Sage**, puis `sage:rapprocher` : toutes les opérations doivent finir « comptabilisées ».

## Postes de travail : quel ordinateur a fait quoi

Chaque navigateur reçoit un identifiant permanent à sa première connexion, et l'envoie avec chaque requête dans l'en-tête `X-Poste`. Le serveur enregistre ensuite le poste (table `postes`) avec :
- son adresse IP et son navigateur ;
- le nom de l'ordinateur, retrouvé par le DNS du réseau (par exemple `PC-CAISSE01.bijou.local`) ;
- le dernier utilisateur connecté.

Toutes les lignes du journal d'audit portent le poste (`poste_id`), et chaque opération retient le poste d'où elle a été saisie.

- **Écran Administration > Postes de travail.** On y voit la liste des ordinateurs. L'administrateur peut les nommer (« Caisse boutique 1 »), les bloquer ou les autoriser. Le bouton « Historique des actions » ouvre le journal d'audit filtré sur ce poste.
- **Option `POSTES_APPROBATION=true`.** Un ordinateur qui se connecte pour la première fois reste bloqué jusqu'à ce que l'administrateur l'autorise. L'administrateur peut toujours se connecter.
- **Limites.**
  - Un navigateur ne donne pas le nom de l'ordinateur : il vient du DNS, et seulement quand le réseau le connaît. Sinon, il faut donner un nom au poste.
  - Effacer les données du navigateur, ou changer de navigateur, fait apparaître le même ordinateur comme un nouveau poste.
  - Derrière un proxy, l'adresse IP vue par le serveur est celle du proxy : il faut alors activer `trustProxy` dans `config/app.ts`.

| Route | Rôle |
|---|---|
| `GET /api/poste` | Le poste courant (barre d'état) |
| `GET /api/postes` | Liste des postes, avec le nombre d'actions et d'opérations de chacun (responsable, comptable, admin) |
| `PATCH /api/postes/:id` | `{ nom, autorise }` (admin) |
| `GET /api/audit?posteId=` | Journal d'audit d'un poste |

## Tester et présenter l'API (Swagger, Redoc, Postman)

Les 46 routes sont décrites dans une spécification **OpenAPI 3** : `docs/api/openapi.yaml` et `openapi.json`. Ces fichiers sont générés par `docs/api/generer.py`, à relancer après chaque changement de route.

| Outil | Adresse ou fichier | À quoi il sert |
|---|---|---|
| **Swagger UI** | http://localhost:3333/docs | Essayer chaque route depuis le navigateur (« Try it out ») |
| **Redoc** | http://localhost:3333/redoc | Documentation claire à montrer pendant la présentation |
| **Postman** | `docs/api/caisse-sage.postman_collection.json` | Collection prête à importer : 46 requêtes rangées en 8 dossiers |
| Spécification | http://localhost:3333/openapi.json (ou `.yaml`) | À importer dans Postman, Insomnia, ou tout autre outil |

Les pages `/docs` et `/redoc` chargent Swagger UI et Redoc depuis Internet (CDN jsDelivr). Elles sont actives par défaut, sauf en production où il faut `DOCS_API=true`.

**Dans Swagger.**
1. Ouvrir la section Session et lancer `POST /auth/login` avec l'exemple prérempli (`admin` / `ChangezMoi2026!`).
2. Le jeton est mis tout seul dans « Authorize ». Toutes les autres routes sont alors utilisables.

**Dans Postman.**
1. Faire Import, puis choisir `caisse-sage.postman_collection.json`.
2. Lancer « Se connecter » : le jeton est enregistré dans la variable `token` de la collection et servira pour toutes les requêtes.
3. La variable `baseUrl` vaut `http://localhost:3333/api`. La changer pour tester un autre serveur.
4. Chaque requête envoie l'en-tête `X-Poste` : Postman apparaît comme un poste de travail dans le journal d'audit.

### Scénario de démonstration (une journée complète)

1. **Connexion.** `POST /auth/login` renvoie le jeton et le rôle.
2. **Référentiels.** `GET /caisses`, `GET /modes-reglement`, `GET /tiers?type=client` : ce sont les données copiées de Sage.
3. **Ouverture.** `POST /journees` avec `{"caisseId": 1}`. Le fond est repris de la dernière clôture.
4. **Saisies.** `POST /operations`, trois fois :
   - un règlement client avec `tiersId` ;
   - une entrée avec un compte ;
   - une sortie. Elle demande un justificatif : dans Postman, passer le corps en form-data et joindre une photo.
5. **Solde.** `GET /caisses/1/journee` donne le théorique en espèces.
6. **Règle métier refusée.** `POST /journees/{id}/cloture` avec un comptage faux et sans commentaire renvoie 422 « Écart de … FCFA entre le comptage et le théorique : un commentaire est obligatoire ».
7. **Clôture.** La même requête, avec un commentaire.
8. **Validation.** `POST /journees/{id}/validation` : les opérations passent en « validée ».
9. **Rapports.** `GET /rapports/journal?du=…&au=…` en JSON, puis avec `&format=pdf` et `&format=xlsx`. Dans Postman, utiliser « Send and Download ».
10. **Traçabilité.** `GET /audit?entite=operation` liste chaque action avec l'utilisateur, l'IP et le poste. `GET /postes` liste les ordinateurs.
11. **Sécurité.** Se connecter avec un compte caissier et appeler `GET /utilisateurs` : la réponse est 403. Appeler sans jeton : la réponse est 401.

## Rôles

| Rôle | Peut faire |
|---|---|
| caissier | Ouvrir, saisir, annuler et clôturer, sur **sa** caisse uniquement |
| responsable | Tout ce que fait le caissier, sur toutes les caisses, plus valider, rouvrir et consulter l'audit |
| comptable | Consulter les opérations, les journées, les états et l'audit ; lancer le transfert et le rapprochement |
| admin | Tout, plus les utilisateurs, la synchronisation Sage et les modes de règlement |

## Points à confirmer à la revue

1. **Colonnes Sage.** Si `node ace sage:sync` passe sans erreur, les colonnes lues sont les bonnes.
2. **Modes de règlement.** La capture du contrôle de caisse confirme que `N_Reglement = 3` correspond aux espèces sur BIJOU. Pour les autres modes, vérifier dans Structure > Modes de règlement.
3. **Comptes autorisés** par nature dans `config/caisse.ts`, à voir avec le comptable.
4. **Comptabilisation (S10)** : elle n'a pas pu être capturée, parce que l'exercice de la copie s'arrête en 2019. Le rapprochement suppose que `EC_No` désigne l'écriture de trésorerie. C'est à confirmer par la capture.
5. **Annulation** : montant négatif dans `F_CREGLEMENT`. C'est à confirmer par une capture d'annulation dans Sage.
6. **Sceau `cbHash`** : il n'est pas calculé par l'application (voir `docs/captures-sage.md`).
