# Captures Sage 100c — ce que chaque trace montre

Base de test : copie **BIJOU** (Sage 100c / 100cloud), caisse n°3 **CAIS**, caissier n°4, client comptoir **COMPTOIR**.
Toutes les traces ont été prises avec SQL Server Profiler et exportées en **XML** (Fichier › Enregistrer sous › Fichier de trace XML).
Aucune requête SQL n'a été lancée à la main : toutes les vérifications ont été faites à l'écran dans Sage.

> Lecture des traces : le fichier XML se déclare en `utf-16` alors que son contenu est en UTF-8.
> Le script `outils/lire.py` remplace la déclaration avant l'analyse et n'affiche que les INSERT / UPDATE / DELETE.

## Réglage Profiler commun à toutes les captures

1. Fichier › Nouvelle trace › serveur de la copie Sage.
2. Modèle **TSQL_Replay** (ou Standard), onglet *Sélection des événements* : garder `RPC:Starting`, `RPC:Completed`, `SQL:BatchStarting`, `SQL:BatchCompleted`.
3. *Filtres de colonnes* › `DatabaseName` *comme* `BIJOU` (sinon on capture tout le serveur).
4. Démarrer la trace **juste avant** le clic qui déclenche l'action, et la mettre en pause juste après. Une trace = une action.
5. Exporter en XML et noter l'heure de l'action (elle sert à retrouver les lignes dans la trace).

---

## Tableau de bord

| Capture | Action Sage | Résultat | Tables écrites |
|---|---|---|---|
| `trace9.trc` | Validation du ticket n°1 (SCD) | ✅ | F_DOCENTETE, F_DOCLIGNE, F_DOCLIGNEEMPL, F_ARTSTOCK, F_ARTSTOCKEMPL, F_DOCREGL, F_CREGLEMENT, P_COLREGLEMENT |
| `trace_test.xml` | Saisie du règlement du ticket n°2 | ✅ (partielle) | F_DOCREGL, F_CREGLEMENT, F_REGLECH |
| `S10_comptabilisation.xml` | Mise à jour comptable depuis la Gestion commerciale | aucune écriture | — (lecture seule) |
| `s9_tentative_trace.xml` | Fermeture de caisse | ✅ | aucune (déverrouillage) |
| `S9_controle_caisse.xml` | Contrôle de caisse avec écart | ✅ | F_CREGLEMENT (+ sceau cbHash) |
| `s9b_cloture.xml` | Clôture — 1er essai | ❌ modèle PDF introuvable | — |
| `s9b_cloture2.xml` | Clôture — 2e essai | ❌ caisse non fermée | — (table temporaire seulement) |
| `S9b_cloture3.xml` | Clôture — réussie | ✅ | F_TICKETARCHIVE, F_LIGNEARCHIVE, F_REGLEARCHIVE, F_DOCENTETE, F_DOCLIGNE, F_DOCREGL, F_REGLECH, F_DOCCURRENTPIECE, F_AUDITCIAL, F_CREGLEMENT, F_CAISSETOTAL |
| `S10_compta_SCD.xml` / `S10_compta_SCD2.xml` | Mise à jour comptable (SCD) | ❌ filtre / exercice | — |
| `s10_reglement_ventes.xml` | Mise à jour comptable des règlements | ❌ exercice 2019 | — |
| (13/11) règlement client | Saisie d'un règlement client par chèque | ✅ | F_CREGLEMENT, P_COLREGLEMENT |
| (09/11) mouvement de caisse | Saisie d'une sortie de caisse | ✅ | F_CREGLEMENT |

Reste à capturer : **la comptabilisation (S10)**, bloquée par l'exercice comptable (voir la fin du document).

---

## 1. Règlement client (capture du 13/11)

**Ce que c'est.** La saisie d'un règlement client « classique » (Traitement › Règlements clients), hors SCD : un chèque de 16 000 du client DBIJOUX.

**Tables touchées.**
- `F_CREGLEMENT` — INSERT d'une ligne : RG_No 7, CT_NumPayeur `DBIJOUX`, RG_Libelle `CHQ N°1`, RG_Montant 16000, N_Reglement 1 (chèque), RG_Type 0 (client), RG_TypeReg 0, CG_Num `4110000`, RG_Piece `7`.
- `P_COLREGLEMENT` — UPDATE du compteur `CR_Numero01` de 7 à 8.

**Ce qu'on apprend.**
- `RG_No` est calculé par Sage avec `SELECT MAX(RG_No)+1 … WITH (UPDLOCK, TABLOCK)` juste avant l'INSERT.
- `CR_Numero01` contient le **prochain** numéro de pièce : on lit 7, on écrit la pièce 7, puis on passe le compteur à 8.
- L'INSERT a lieu **avant** la mise à jour du compteur, le tout encadré par `CB_LockVrac 'P_COLREGLEMENT'` / `CB_UnLockVrac`.
- Sage prévient les autres postes avec `CB_Notify 'P_COLREGLEMENT',8,86` puis `CB_Notify 'F_CREGLEMENT',4,0,<cbMarq>`.

**Reproduire.** Gestion commerciale › Traitement › Règlements clients › Nouveau. Client DBIJOUX, mode Chèque, montant 16 000, libellé « CHQ N°1 ». Démarrer la trace, cliquer sur **OK**, arrêter la trace.

## 2. Mouvement de caisse (capture du 09/11)

**Ce que c'est.** Une sortie d'espèces de 14 000 sur la caisse CAIS, libellé « test », compte 21810.

**Tables touchées.** `F_CREGLEMENT` — INSERT d'une ligne de 43 colonnes. Valeurs clés : RG_Type 2 (mouvement), RG_TypeReg 4 (sortie), N_Reglement 3 (espèces), JO_Num `CAIS`, CG_NumCont `5310`, CG_Num `21810`, CT_NumPayeur NULL, RG_Heure `000153105`, RG_Piece `2`, CA_No 3, CO_NoCaissier 4, RG_Ticket 1, RG_Valide 1, RG_DateEchCont `1753-01-01`, cbCreateur `COLS`.

**Ce qu'on apprend.** C'est la ligne de référence pour le connecteur : le test `tests/unit/sage_creglement.spec.ts` reconstruit exactement cette ligne à partir d'une opération de l'application.
Codes `RG_TypeReg` observés : 0 règlement, 2 fond de caisse, 4 sortie, 5 entrée, 6 remise à zéro, 7 écart de contrôle.

**Reproduire.** Saisie de caisse décentralisée › Mouvements de caisse › Sortie. Caisse CAIS, montant 14 000, compte 21810, libellé « test ». Trace autour du clic **Enregistrer**.

## 3. `trace9.trc` — validation du ticket n°1

**Ce que c'est.** Saisie d'un ticket SCD (article BAAR01, 403 HT) puis sa validation avec un paiement en espèces.

**Tables touchées, dans l'ordre.**
1. `F_DOCENTETE` — INSERT du ticket : DO_Domaine 3 (caisse), DO_Type 30 (ticket), client COMPTOIR, CG_Num 4110000, CA_No 3, caissier 4.
2. `F_DOCLIGNE` — INSERT de la ligne BAAR01 ; `F_DOCLIGNEEMPL` — emplacement de stock.
3. `F_ARTSTOCK`, `F_ARTSTOCKEMPL` — UPDATE des quantités.
4. À la validation : `CB_LockVrac 'P_COLREGLEMENT'`, UPDATE `P_COLREGLEMENT` (compteur), UPDATE `F_CREGLEMENT` (RG_Piece `12`, RG_Ticket 1), UPDATE `F_DOCREGL` (DR_Equil 1), UPDATE `F_DOCENTETE` (DO_Valide 1).
5. **Sceaux** : calcul de `cbHash` sur F_DOCENTETE, F_DOCLIGNE, F_DOCREGL et F_CREGLEMENT (cbMarq 1009), puis RG_Valide 1.

**Ce qu'on apprend.** Pour un ticket, le règlement est inséré **sans numéro de pièce** pendant la saisie (`RG_Ticket = 2`). La pièce n'est attribuée qu'à la validation (`RG_Ticket` passe à 1). Les sceaux sont posés à ce moment-là.

**Reproduire.** SCD › Saisie des tickets › Nouveau ticket. Article BAAR01, quantité 1. Démarrer la trace, cliquer sur **Valider**, mode Espèces, confirmer, arrêter la trace.
Si Sage demande un modèle d'impression, voir la note sur le modèle `.bgc` au § 7.

## 4. `trace_test.xml` — règlement du ticket n°2

**Ce que c'est.** L'ajout de la ligne de paiement (789,36 en espèces) sur le ticket n°2 à 12:03:28. La validation est tombée après la pause de la trace.

**Tables touchées.**
- `F_DOCREGL` — INSERT de l'échéance (DR_No 63, 789,36, N_Reglement 3).
- `F_CREGLEMENT` — INSERT (RG_No 15) : CT_NumPayeur COMPTOIR, libellé `Règlt ticket 2 du 30/11/26`, N_Reglement 3, RG_Impute 1, RG_Type 0, RG_Cours 1, N_Devise 1, JO_Num CAIS, CG_NumCont NULL, CG_Num 4110000, RG_TypeReg 0, **RG_Piece vide**, **RG_Ticket 2**, CT_NumPayeurOrig COMPTOIR, RG_DateEchCont = date du jour, **RG_Valide 0**.
- `F_REGLECH` — INSERT du lien règlement 15 ↔ échéance 63.

**Ce qu'on apprend.** Confirme le § 3 : avant validation, `RG_Ticket = 2`, pièce vide, `RG_Valide = 0`. Pour un règlement client, `CG_NumCont` est NULL et `RG_DateEchCont` est la date du jour (contre `1753-01-01` pour un mouvement).

**Reproduire.** Nouveau ticket avec deux lignes, bouton **Règlement**, Espèces, saisir le montant. Trace autour du clic **OK** de la fenêtre de règlement.

## 5. `S10_comptabilisation.xml` — mise à jour comptable depuis la Gestion commerciale

**Ce que c'est.** Traitement › Mise à jour de la comptabilité › Règlements des ventes, lancé depuis la Gestion commerciale.

**Tables touchées.** Aucune écriture. Seulement des parcours d'index `CB_EqGreaterIRG_DATE` / `CB_NextIRG_DATE` sur F_CREGLEMENT : Sage a cherché des règlements à comptabiliser et n'en a pas trouvé dans la sélection.

**Reproduire.** Voir § 9 ; c'est le même écran.

## 6. `s9_tentative_trace.xml` — fermeture de caisse

**Ce que c'est.** SCD › Fermeture de caisse. La caisse s'est fermée sans rien demander.

**Tables touchées.** Aucune écriture. Lectures `CB_EqGreaterIDO_CAISSE`, `CB_EqGreaterICS_NO`, puis `CB_UnLockRecord 'F_CAISSE',3,3`.

**Ce qu'on apprend.** L'ouverture de caisse pose un **verrou applicatif** sur la ligne F_CAISSE n°3 (`CB_LockRecord 'F_CAISSE',3,3`). La fermeture ne fait que retirer ce verrou. Tant qu'il est posé, la clôture refuse de tourner (« la caisse n'est pas fermée »).

**Reproduire.** SCD › Ouverture de caisse (CAIS) puis, trace démarrée, SCD › **Fermeture de caisse**.

## 7. `S9_controle_caisse.xml` — contrôle de caisse avec écart

**Ce que c'est.** SCD › Contrôle de caisse à 13:45:59. Montant compté inférieur de 1 000 au montant théorique en espèces.

**Tables touchées.** `F_CREGLEMENT` — INSERT (RG_No 16) : CT_NumPayeur NULL, libellé `Ecart contrôle de caisse`, RG_Montant **-1000**, N_Reglement 3, RG_Type 2, JO_Num CAIS, CG_NumCont NULL, CG_Num NULL, **RG_TypeReg 7**, RG_Piece vide, CO_NoCaissier 0, RG_Ticket 1, RG_Valide 1.
Puis le sceau : `TABLOCKX HOLDLOCK` sur F_CREGLEMENT, lecture du hash précédent **pour la même caisse** (CA_No 3), `MAX(cbHashOrder)+1 = 12` **sur toute la table**, `cbHashVersion = 1`.

**Ce qu'on apprend.**
- L'écart est un règlement de type mouvement (RG_Type 2, RG_TypeReg 7), signé, sans compte ni pièce.
- La chaîne de sceaux est **par caisse**, mais l'ordre `cbHashOrder` est **global**.
- La ligne « Règlements Espèces 1 272,96 » de l'écran est la somme des deux tickets (483,60 + 789,36), ce qui confirme **N_Reglement 3 = Espèces**.
- Le théorique « selon valeurs globales » inclut les chèques (41 000). Décision à prendre : comptage global ou par mode de règlement. L'application compte aujourd'hui les espèces seules.

**Reproduire.** Caisse ouverte avec au moins un ticket validé en espèces. SCD › **Contrôle de caisse**, saisir un montant compté différent du théorique, trace autour du clic **OK**.

## 8. `s9b_cloture.xml` et `s9b_cloture2.xml` — clôtures échouées

**Ce que c'est.** Deux essais de SCD › Clôture de caisse.

1. **1er essai** : « Le fichier spécifié est introuvable ». Le modèle d'impression de la facture de regroupement n'existait pas.
   Correction : Fichier › Paramètres › Documents › *Validation des factures de vente – Modèle par défaut* = `…\Gestion commerciale 100c\Documents standards\Ventes\Facture client logo.bgc`.
2. **2e essai** : « La caisse n'est pas fermée ». Il faut faire la **Fermeture** (§ 6) avant la clôture.
   Seule trace d'activité : création puis suppression d'une table temporaire `#FICHIER0`.

**Tables touchées.** Aucune.

## 9. `S9b_cloture3.xml` — clôture réussie (14:13:41 → 14:13:54)

**Ce que c'est.** La clôture de la journée du 30/11 : archivage des tickets, création d'une facture de regroupement, clôture des règlements et mise à jour du grand total.

**Tables touchées, dans l'ordre.**
1. **Archives** : `F_TICKETARCHIVE` ×2, `F_LIGNEARCHIVE` ×3, `F_REGLEARCHIVE` ×2. Copie des tickets avant suppression.
2. **Facture FA00009** : INSERT `F_DOCENTETE` (DO_Domaine 0, DO_Type 6, 1 060,80 HT / 1 272,96 TTC) ; `F_DOCCURRENTPIECE` passe à FA00010 ; INSERT `F_DOCREGL`.
3. `F_DOCLIGNE` : lignes de facture insérées et regroupées (la bague passe en quantité 2), lignes des tickets supprimées. `F_DOCLIGNEEMPL` nettoyée.
4. `F_REGLECH` : les règlements sont rattachés à l'échéance de la facture.
5. Suppression des tickets : `F_DOCENTETE` (cbMarq 1069 et 1070), `F_DOCREGL` (62, 63), `F_REGLECH` (1, 2).
6. Totaux de la facture (UPDATE DO_TotalHT…), puis validation : DO_Valide 1, `DO_FactureFile` (GUID du PDF), sceaux cbHash sur entête, lignes et échéance.
7. `F_AUDITCIAL` : INSERT « Purge tickets au 30/11/26 ».
8. `F_CREGLEMENT` : `RG_Cloture = 1` sur 15 lignes (cbMarq 1 à 7, 9 à 13, 1009, 1010, 1011), c'est-à-dire tous les règlements non clôturés de la caisse, pas seulement ceux du jour. Trois d'entre elles (7, 11, 12) passent aussi `RG_Valide = 1` et reçoivent un nouveau sceau (cbHashOrder 13, 14, 15).
9. `F_CAISSETOTAL` : INSERT (CA_No 3, CAT_No 1, grand total 15 272,96) puis son sceau.

**Ce qu'on apprend.** La clôture est l'étape la plus lourde et celle qui porte la conformité anti-fraude : archives, grand total perpétuel, piste d'audit, sceaux chaînés. **Recommandation : laisser la clôture à Sage.** L'application transfère des règlements validés (`RG_Cloture = 0`) et Sage les clôture comme d'habitude.

**Reproduire.** Caisse fermée (§ 6), modèle `.bgc` réglé (§ 8). SCD › **Clôture de caisse**, caisse CAIS, date du jour. Trace autour du clic **OK**. Prévoir une bonne minute : beaucoup de lignes.

## 10. `S10_compta_SCD*.xml` et `s10_reglement_ventes.xml` — comptabilisation bloquée

**Ce que c'est.** Traitement › Mise à jour de la comptabilité (factures des ventes, puis règlements des ventes).

**Pourquoi rien n'est écrit.**
1. `S10_compta_SCD.xml` : filtre « N° Facture » de 1 à 1, alors que la facture s'appelle FA00009.
2. `S10_compta_SCD2.xml` et `s10_reglement_ventes.xml` : « La sélection est incorrecte ». L'exercice comptable de BIJOU.MAE se termine le **31/12/2019**, donc aucune pièce de 2026 ne peut être comptabilisée.

**Pour débloquer** (au choix) :
- **recommandé** : refaire les captures sur une copie récente de la base de production ;
- ou créer les exercices 2020 → 2026 dans la Comptabilité de la copie, avec l'accord du responsable.

**Reproduire ensuite.** Gestion commerciale › Traitement › Mise à jour de la comptabilité › **Règlements des ventes**, période du jour, caisse CAIS. Trace autour du clic **OK**. Tables attendues : `F_ECRITUREC` (INSERT), `F_CREGLEMENT` (RG_Compta 1, EC_No), éventuellement `F_ECRITUREA`.

---

## Points ouverts pour la revue

1. **Formule du `cbHash`** (SHA-256, 32 octets) inconnue. C'est le principal risque du connecteur : une ligne écrite sans sceau valide peut être signalée par Sage.
   Piste retenue : la clôture (§ 9) a validé et scellé elle-même les trois règlements qui étaient encore à `RG_Valide = 0` (cbMarq 7, 11 et 12 ; le cbMarq 7 est très probablement le règlement client du 13/11, saisi hors SCD). Le connecteur écrit donc ses lignes avec `RG_Valide = 0` et sans sceau, et laisse la clôture Sage les sceller.
   À vérifier sur la copie : transférer quelques opérations, faire la clôture dans Sage, puis contrôler dans Sage que la clôture passe sans message.
   Si ça ne suffit pas, il reste les **Objets Métiers Sage**, qui calculent le sceau.
2. **Clôture** laissée à Sage (voir § 9).
3. **Comptage** global ou par mode (voir § 7).
4. **S10** à capturer sur une base dont l'exercice est ouvert (voir § 10).
5. **Contre-passation** : montant négatif dans F_CREGLEMENT (comme l'écart du § 7), à confirmer par une capture d'annulation dans Sage.
6. **Accès concurrent avec Sage** : Sage protège son compteur de pièces avec un verrou applicatif (`CB_LockVrac 'P_COLREGLEMENT'`), et l'application avec des verrous SQL. Le test de numérotation vérifie l'application seule. Il faut aussi un essai avec un poste Sage qui saisit des règlements pendant un transfert (voir le README, étape 5).

## Lien avec le code

| Capture | Où elle sert |
|---|---|
| 09/11 mouvement | `app/domain/sage_creglement.ts` (ligne complète) et `tests/unit/sage.spec.ts` (comparaison) |
| 13/11 règlement client | numérotation `RG_No` / `P_COLREGLEMENT` dans `app/services/sage/connecteur.ts`, comparaison dans `tests/unit/sage.spec.ts` |
| trace_test | valeurs `CG_NumCont` et `RG_DateEchCont` d'un règlement |
| S9_controle_caisse | codes `RG_TypeReg`, `N_Reglement = 3` espèces, montant négatif |
| S9b_cloture3 | choix `RG_Valide = 0` (`config/sage.ts`), clôture laissée à Sage |
| S10 (à refaire) | rapprochement `F_ECRITUREC` dans `app/services/sage/rapprochement_service.ts` |
