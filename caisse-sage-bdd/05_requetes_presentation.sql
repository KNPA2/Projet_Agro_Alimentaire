-- =====================================================================
--  CAISSE SAGE 100c — REQUÊTES POUR LA PRÉSENTATION
--
--  À ouvrir dans pgAdmin : base « caisse » > Query Tool > ouvrir ce fichier.
--  Ne lancez PAS tout le fichier d'un coup : sélectionnez UNE requête
--  à la souris, puis F5 (ou le bouton ▶).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. CE QUE CONTIENT LA BASE
-- ---------------------------------------------------------------------

-- Les tables et leur nombre de lignes
SELECT t.table_name AS "table",
       (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I', t.table_name), false, true, '')))[1]::text::int AS lignes
FROM information_schema.tables t
WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
ORDER BY t.table_name;

-- Les journées de caisse (fond, théorique, compté, écart, qui a fait quoi)
SELECT * FROM v_journees;

-- Le journal de caisse, opération par opération
SELECT * FROM v_journal_caisse;

-- Qui a fait quoi, quand, depuis quel ordinateur
SELECT * FROM v_audit;

-- Le comptage des billets et pièces d'une clôture
SELECT type, valeur, quantite, valeur * quantite AS total
FROM comptages WHERE journee_id = 2 ORDER BY type, valeur DESC;

-- Les mots de passe ne sont jamais stockés en clair
SELECT login, role, left(password, 40) || '…' AS mot_de_passe_chiffre FROM users;


-- ---------------------------------------------------------------------
-- 2. LES RÈGLES QUE LA BASE FAIT RESPECTER ELLE-MÊME
--    Chacune de ces requêtes DOIT échouer : c'est la démonstration.
-- ---------------------------------------------------------------------

-- a) Le journal d'audit ne se modifie pas…
UPDATE audit_logs SET action = 'triche' WHERE id = 1;
--    → ERREUR : Le journal d'audit ne peut pas être modifié

-- b) …et ne s'efface pas
DELETE FROM audit_logs WHERE id = 1;
--    → ERREUR : Le journal d'audit ne peut pas être modifié

-- c) Un montant est toujours positif (le sens vient de la nature)
UPDATE operations SET montant = -5000 WHERE id = 1;
--    → ERREUR : viole la contrainte « operations_montant_positif »

-- d) Deux opérations d'une même caisse ne peuvent pas avoir le même n° de pièce
UPDATE operations SET numero = 1 WHERE id = 2;
--    → ERREUR : viole la contrainte « operations_caisse_id_numero_unique »

-- e) Une seule journée ouverte à la fois par caisse
INSERT INTO journees (caisse_id, date, statut, fond_ouverture, ouverte_par, ouverte_le, created_at)
VALUES (1, CURRENT_DATE + 10, 'ouverte', 0, 2, now(), now()),
       (1, CURRENT_DATE + 11, 'ouverte', 0, 2, now(), now());
--    → ERREUR : viole la contrainte « journees_une_ouverte_par_caisse »

-- f) Une opération ne peut être annulée qu'une seule fois
INSERT INTO operations (caisse_id, journee_id, numero, nature, date, montant, libelle,
                        mode_reglement_id, annule_id, saisie_par, created_at)
VALUES (1, 2, 99, 'reglement_client', CURRENT_DATE, 75000, 'Deuxième annulation', 3, 7, 2, now());
--    → ERREUR : viole la contrainte « operations_annule_id_unique »

-- g) Une opération doit pointer vers un mode de règlement qui existe
UPDATE operations SET mode_reglement_id = 999 WHERE id = 1;
--    → ERREUR : viole la contrainte « operations_mode_reglement_id_foreign »


-- ---------------------------------------------------------------------
-- 3. LE LIEN AVEC SAGE
-- ---------------------------------------------------------------------

-- Opérations transférées dans F_CREGLEMENT : n° Sage, pièce, marqueur anti-doublon
SELECT numero, libelle, montant, statut, sage_rg_no, sage_piece, sage_marqueur, transferee_le
FROM operations WHERE transfert_id IS NOT NULL ORDER BY numero;

-- Le lot de transfert et son détail
SELECT id, statut, du, au, nb_ecrites, nb_rattachees, nb_erreurs, jsonb_pretty(detail) AS detail
FROM transferts;

-- Les postes de travail (le dernier est un ordinateur inconnu, bloqué)
SELECT nom, nom_machine, derniere_ip, navigateur, autorise FROM postes ORDER BY id;
