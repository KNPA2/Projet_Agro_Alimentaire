-- =====================================================================
--  CAISSE SAGE 100c — BASE DE DONNÉES POSTGRESQL
--  Script 3/4 : données de démonstration
--
--  À exécuter dans la base « caisse », juste après 02_tables.sql.
--  Toutes les données sont FICTIVES. Elles remplacent la synchronisation
--  avec Sage, qui n'est pas branchée pour la démonstration.
--
--  Les dates sont calculées à partir du jour où le script est lancé :
--    J-2 : caisse principale  → journée validée puis transférée vers Sage
--    J-1 : caisse principale  → journée clôturée avec un écart de 500 FCFA,
--                               une annulation, en attente de validation
--    J-1 : caisse boutique    → journée validée
--    Aujourd'hui : aucune journée ouverte, pour la faire en direct.
--
--  Mot de passe de tous les comptes : ChangezMoi2026!
--    admin    administrateur
--    mkone    caissière, caisse principale
--    abamba   caissière, caisse boutique
--    straore  responsable de caisse
--    kyao     comptable
-- =====================================================================

SET client_encoding = 'UTF8';
SET ROLE caisse;

BEGIN;

-- Deux petites fonctions temporaires (supprimées en fin de session)
--   pg_temp.j(2)          → la date d'il y a 2 jours
--   pg_temp.t(2, '08:15') → ce jour-là à 08 h 15, heure d'Abidjan
CREATE FUNCTION pg_temp.j(n integer) RETURNS date
  LANGUAGE sql AS $$ SELECT CURRENT_DATE - n $$;
CREATE FUNCTION pg_temp.t(n integer, heure text) RETURNS timestamptz
  LANGUAGE sql AS $$ SELECT ((CURRENT_DATE - n) + heure::time) AT TIME ZONE 'Africa/Abidjan' $$;

-- Les lignes d'audit sont préparées ici puis versées dans audit_logs à la fin,
-- dans l'ordre chronologique (l'écran Audit les trie par numéro)
CREATE TEMP TABLE audit_tmp (
  user_id integer, action text, entite text, entite_id integer,
  avant jsonb, apres jsonb, ip text, poste_id integer, created_at timestamptz
) ON COMMIT DROP;

-- =====================================================================
-- 1. RÉFÉRENTIELS (normalement copiés depuis Sage par « sage:sync »)
-- =====================================================================

INSERT INTO caisses (id, sage_ca_no, intitule, journal_code, sage_caissier_no, actif, synced_at, created_at) VALUES
  (1, 1, 'Caisse principale',       'CAIS', 3, true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (2, 2, 'Caisse boutique Plateau', 'CAI2', 5, true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00'));

INSERT INTO collaborateurs (id, sage_co_no, nom, prenom, actif, synced_at, created_at) VALUES
  (1, 3, 'KONÉ',  'Mariam', true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (2, 5, 'BAMBA', 'Aya',    true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00'));

INSERT INTO tiers (id, sage_ct_num, intitule, type, compte_collectif, actif, synced_at, created_at) VALUES
  (1, 'C0001', 'Ets KOFFI & Fils',             'client',      '4110000', true,  pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (2, 'C0002', 'Boutique AWA',                 'client',      '4110000', true,  pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (3, 'C0003', 'Société Ivoire Distribution',  'client',      '4110000', true,  pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (4, 'C0004', 'Restaurant Le Maquis',         'client',      '4110000', false, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (5, 'F0001', 'Papeterie du Plateau',         'fournisseur', '4010000', true,  pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (6, 'F0002', 'Transports N''GUESSAN',        'fournisseur', '4010000', true,  pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00'));

INSERT INTO comptes (id, sage_cg_num, intitule, actif, synced_at, created_at) VALUES
  (1,  '4010000', 'Fournisseurs',                      true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (2,  '4110000', 'Clients',                           true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (3,  '4711000', 'Compte d''attente',                 true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (4,  '5211000', 'Banque',                            true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (5,  '5711000', 'Caisse principale',                 true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (6,  '5712000', 'Caisse boutique Plateau',           true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (7,  '5810000', 'Virements de fonds',                true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (8,  '6052000', 'Fournitures de bureau',             true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (9,  '6068000', 'Autres achats (eau, café)',         true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (10, '6181000', 'Frais de transport',                true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (11, '6251000', 'Voyages et déplacements',           true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (12, '7011000', 'Ventes de marchandises',            true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00'));

INSERT INTO journaux (id, sage_jo_num, intitule, type, compte_tresorerie, actif, synced_at, created_at) VALUES
  (1, 'CAIS', 'Caisse principale',       2, '5711000', true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (2, 'CAI2', 'Caisse boutique Plateau', 2, '5712000', true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (3, 'BQ1',  'Banque',                  2, '5211000', true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (4, 'VTE',  'Ventes',                  1, NULL,      true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (5, 'ACH',  'Achats',                  0, NULL,      true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00'));

INSERT INTO modes_reglement (id, sage_indice, intitule, code, especes, actif, synced_at, created_at) VALUES
  (1, 1, 'Chèque',         'CHQ', false, true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (2, 2, 'Virement',       'VIR', false, true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (3, 3, 'Espèces',        'ESP', true,  true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (4, 4, 'Carte bancaire', 'CB',  false, true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00')),
  (5, 5, 'Mobile money',   'MM',  false, true, pg_temp.t(3, '07:00'), pg_temp.t(3, '07:00'));

-- =====================================================================
-- 2. UTILISATEURS (mot de passe ChangezMoi2026!, chiffré en scrypt)
-- =====================================================================

INSERT INTO users (id, login, nom, password, role, caisse_id, collaborateur_id, actif, created_at) VALUES
  (1, 'admin',   'Administrateur',
   '$scrypt$n=16384,r=8,p=1$hr1gETWUv0+pXLpSgOtEKQ$WCItuP1iI6OEC+tgvdWHLh28c9syJlgHPVpUkCDYTrIoEFmDmZmUboGs8XLT1gkKEkMP0sWkwIOUKH9aGNV47g',
   'admin', NULL, NULL, true, pg_temp.t(3, '07:05')),
  (2, 'mkone',   'Mariam KONÉ',
   '$scrypt$n=16384,r=8,p=1$0D/wGErAa5RVZoT1BPIIHw$0CtiDEuiROAIg+fc2hGC8rAlgivmQQWokid8CNYF+IE10ykdpEdCfGEv/eKLekPFLfSRRWc9Zoe2uSKpPFPN2g',
   'caissier', 1, 1, true, pg_temp.t(3, '07:10')),
  (3, 'abamba',  'Aya BAMBA',
   '$scrypt$n=16384,r=8,p=1$ukA+CGKVmRWlg46LbWf3eg$ZYA4ipiQaJzxtrG2erVc7sgK0Pu77lUar/mPirjCzTb7qTH5TbJbug5o8Ulh2Svtg6+AP67oPJ6yHKVcr6ByDQ',
   'caissier', 2, 2, true, pg_temp.t(3, '07:10')),
  (4, 'straore', 'Seydou TRAORÉ',
   '$scrypt$n=16384,r=8,p=1$pIFWd7zC6BPMXvSUYfiSTw$WVHIvVhIsvMww+NnjWGijeh6S0EJrX3jguf/fbzWuTWopYkbhG9NQ+GlN45LOnmb5vYQwZYVm2sK3Kl3AYsZTQ',
   'responsable', NULL, NULL, true, pg_temp.t(3, '07:10')),
  (5, 'kyao',    'Koffi YAO',
   '$scrypt$n=16384,r=8,p=1$e4HsB8R3U4yt2o0Ie1Wpqg$kuuYbvAG41LCmD0jP8pkYCu5Ndl8p3GEj7fQtnH091FLVNhPIER/t9H3C+AF+3zjGxZ7JvhbTJJy96xJ8HfmUg',
   'comptable', NULL, NULL, true, pg_temp.t(3, '07:10'));

-- =====================================================================
-- 3. POSTES DE TRAVAIL (le 4e est un ordinateur inconnu, bloqué)
-- =====================================================================

INSERT INTO postes (id, identifiant, nom, nom_machine, derniere_ip, navigateur, autorise,
                    dernier_user_id, premiere_vue, derniere_vue, created_at) VALUES
  (1, '7f3c2a10-5b1e-4c8a-9d2f-1a2b3c4d5e01', 'PC caisse principale', 'PC-CAISSE1',  '192.168.1.20',
   'Chrome 131 / Windows 11', true,  2, pg_temp.t(3, '07:40'), pg_temp.t(1, '18:10'), pg_temp.t(3, '07:40')),
  (2, '7f3c2a10-5b1e-4c8a-9d2f-1a2b3c4d5e02', 'PC boutique Plateau',  'PC-BOUTIQUE', '192.168.1.35',
   'Edge 131 / Windows 10',   true,  3, pg_temp.t(1, '07:58'), pg_temp.t(1, '18:20'), pg_temp.t(1, '07:58')),
  (3, '7f3c2a10-5b1e-4c8a-9d2f-1a2b3c4d5e03', 'Bureau comptable',     'PC-COMPTA',   '192.168.1.50',
   'Chrome 131 / Windows 11', true,  5, pg_temp.t(1, '08:10'), pg_temp.t(1, '08:20'), pg_temp.t(1, '08:10')),
  (4, '7f3c2a10-5b1e-4c8a-9d2f-1a2b3c4d5e04', NULL,                   NULL,          '192.168.1.77',
   'Firefox 133 / Windows 10', false, NULL, pg_temp.t(1, '13:02'), pg_temp.t(1, '13:02'), pg_temp.t(1, '13:02'));

-- =====================================================================
-- 4. JOURNÉES DE CAISSE
--    Les montants de clôture sont recalculés plus bas (section 7) à partir
--    des opérations, exactement comme le fait l'API.
-- =====================================================================

INSERT INTO journees (id, caisse_id, date, statut, fond_ouverture, ouverte_par, ouverte_le, created_at) VALUES
  -- Caisse principale, J-2 : toute première ouverture, fond saisi par le responsable
  (1, 1, pg_temp.j(2), 'ouverte', 50000,  4, pg_temp.t(2, '07:55'), pg_temp.t(2, '07:55')),
  -- Caisse boutique, J-1 : première ouverture
  (3, 2, pg_temp.j(1), 'ouverte', 20000,  4, pg_temp.t(1, '08:00'), pg_temp.t(1, '08:00'));

-- =====================================================================
-- 5. OPÉRATIONS (saisies en brouillon, comme dans l'application)
-- =====================================================================

INSERT INTO operations (id, caisse_id, journee_id, numero, nature, date, montant, libelle, reference, banque,
                        tiers_id, compte, mode_reglement_id, justificatif, saisie_par, poste_id, created_at) VALUES
  -- Caisse principale, J-2
  (1, 1, 1, 1, 'reglement_client',      pg_temp.j(2), 150000, 'Règlement facture FA00125', 'FA00125', NULL,
      1, NULL, 3, NULL, 2, 1, pg_temp.t(2, '08:20')),
  (2, 1, 1, 2, 'reglement_client',      pg_temp.j(2),  85000, 'Règlement facture FA00131', 'CHQ 0045871', 'Banque Atlantique',
      2, NULL, 1, NULL, 2, 1, pg_temp.t(2, '09:45')),
  (3, 1, 1, 3, 'sortie',                pg_temp.j(2),  12500, 'Achat ramettes de papier', NULL, NULL,
      NULL, '6052000', 3, 'demo/recu_ramettes.jpg', 2, 1, pg_temp.t(2, '11:10')),
  (4, 1, 1, 4, 'reglement_fournisseur', pg_temp.j(2),  40000, 'Règlement facture papeterie', 'PP-2291', NULL,
      5, NULL, 3, NULL, 2, 1, pg_temp.t(2, '14:30')),
  (5, 1, 1, 5, 'entree',                pg_temp.j(2), 100000, 'Approvisionnement depuis la banque', NULL, NULL,
      NULL, '5810000', 3, NULL, 2, 1, pg_temp.t(2, '16:40')),
  -- Caisse boutique, J-1
  (12, 2, 3, 1, 'reglement_client',     pg_temp.j(1), 120000, 'Règlement facture FA00140', 'VIR 558812', NULL,
      2, NULL, 2, NULL, 3, 2, pg_temp.t(1, '10:05')),
  (13, 2, 3, 2, 'sortie',               pg_temp.j(1),   2000, 'Achat de stylos', NULL, NULL,
      NULL, '6052000', 3, 'demo/recu_stylos.jpg', 3, 2, pg_temp.t(1, '15:30'));

-- Journal d'audit de ces saisies
INSERT INTO audit_tmp (user_id, action, entite, entite_id, avant, apres, ip, poste_id, created_at)
SELECT o.saisie_par, 'operation_creee', 'operation', o.id, NULL,
       to_jsonb(o) - 'created_at' - 'updated_at',
       p.derniere_ip, o.poste_id, o.created_at
FROM operations o JOIN postes p ON p.id = o.poste_id;

-- =====================================================================
-- 6. FONCTION DE CLÔTURE (même calcul que l'API, voir app/domain/regles.ts)
--    théorique espèces = fond + entrées espèces - sorties espèces
--    Une opération d'annulation (annule_id rempli) compte en sens inverse.
-- =====================================================================

CREATE FUNCTION pg_temp.theorique(p_journee integer) RETURNS bigint LANGUAGE sql AS $$
  SELECT j.fond_ouverture + COALESCE(SUM(
           CASE WHEN o.nature IN ('reglement_client', 'entree') THEN 1 ELSE -1 END
         * CASE WHEN o.annule_id IS NULL THEN 1 ELSE -1 END
         * o.montant), 0)
  FROM journees j
  LEFT JOIN operations o ON o.journee_id = j.id
  LEFT JOIN modes_reglement m ON m.id = o.mode_reglement_id
  WHERE j.id = p_journee AND (o.id IS NULL OR m.especes)
  GROUP BY j.fond_ouverture
$$;

-- =====================================================================
-- 7. J-2, CAISSE PRINCIPALE : clôture, comptage, validation, transfert
-- =====================================================================

-- Comptage du tiroir : 24 x 10 000 + 1 x 5 000 + 1 x 2 000 + 1 pièce de 500 = 247 500
INSERT INTO comptages (journee_id, type, valeur, quantite) VALUES
  (1, 'billet', 10000, 24), (1, 'billet', 5000, 1), (1, 'billet', 2000, 1), (1, 'piece', 500, 1);

UPDATE journees j SET
  statut = 'cloturee',
  theorique_especes = pg_temp.theorique(j.id),
  compte_especes = c.total,
  ecart = c.total - pg_temp.theorique(j.id),
  cloturee_par = 2, cloturee_le = pg_temp.t(2, '18:05'), updated_at = pg_temp.t(2, '18:05')
FROM (SELECT journee_id, SUM(valeur * quantite) AS total FROM comptages GROUP BY journee_id) c
WHERE c.journee_id = j.id AND j.id = 1;

UPDATE journees SET statut = 'validee', validee_par = 4, validee_le = pg_temp.t(2, '18:30'),
       updated_at = pg_temp.t(2, '18:30')
WHERE id = 1;
UPDATE operations SET statut = 'validee', updated_at = pg_temp.t(2, '18:30') WHERE journee_id = 1;

-- Transfert vers Sage le lendemain matin par le comptable
INSERT INTO transferts (id, lance_par, statut, caisse_id, du, au, nb_ecrites, nb_rattachees, nb_erreurs,
                        message, debut, fin) VALUES
  (1, 5, 'termine', 1, pg_temp.j(2), pg_temp.j(2), 5, 0, 0,
   '5 opérations écrites dans F_CREGLEMENT (données de démonstration)', pg_temp.t(1, '08:15'), pg_temp.t(1, '08:15'));

UPDATE operations o SET
  statut        = 'transferee',
  transfert_id  = 1,
  sage_rg_no    = 2450 + o.numero,
  sage_cbmarq   = 10230 + o.numero,
  sage_piece    = 'RG' || lpad((844 + o.numero)::text, 6, '0'),
  sage_marqueur = 'CS1-' || lpad(o.numero::text, 6, '0'),
  transferee_le = pg_temp.t(1, '08:15'),
  updated_at    = pg_temp.t(1, '08:15')
WHERE o.journee_id = 1;

UPDATE transferts t SET detail = (
  SELECT jsonb_agg(jsonb_build_object(
           'operationId', o.id, 'numero', o.numero, 'resultat', 'ecrite',
           'rgNo', o.sage_rg_no, 'piece', o.sage_piece, 'cbMarq', o.sage_cbmarq) ORDER BY o.numero)
  FROM operations o WHERE o.transfert_id = t.id)
WHERE t.id = 1;

-- =====================================================================
-- 8. J-1, CAISSE PRINCIPALE : fond repris de la veille, une erreur annulée,
--    clôture avec un écart de -500 FCFA, pas encore validée
-- =====================================================================

INSERT INTO journees (id, caisse_id, date, statut, fond_ouverture, ouverte_par, ouverte_le, created_at)
SELECT 2, 1, pg_temp.j(1), 'ouverte', compte_especes, 2, pg_temp.t(1, '07:50'), pg_temp.t(1, '07:50')
FROM journees WHERE id = 1;

INSERT INTO operations (id, caisse_id, journee_id, numero, nature, date, montant, libelle, reference, banque,
                        tiers_id, compte, mode_reglement_id, justificatif, saisie_par, poste_id, created_at) VALUES
  (6,  1, 2,  6, 'reglement_client', pg_temp.j(1), 60000, 'Règlement facture FA00133', 'OM-778812', NULL,
       3, NULL, 5, NULL, 2, 1, pg_temp.t(1, '08:35')),
  (7,  1, 2,  7, 'reglement_client', pg_temp.j(1), 75000, 'Règlement facture FA00128', 'FA00128', NULL,
       1, NULL, 3, NULL, 2, 1, pg_temp.t(1, '09:50')),
  (8,  1, 2,  8, 'sortie',           pg_temp.j(1),  5000, 'Taxi pour livraison client', NULL, NULL,
       NULL, '6181000', 3, 'demo/recu_taxi.jpg', 2, 1, pg_temp.t(1, '10:30')),
  (9,  1, 2,  9, 'sortie',           pg_temp.j(1),  3500, 'Achat eau et café', NULL, NULL,
       NULL, '6068000', 3, 'demo/recu_eau.jpg', 2, 1, pg_temp.t(1, '11:05'));

-- La pièce 7 a été saisie sur le mauvais client : on l'annule (contre-passation)…
INSERT INTO operations (id, caisse_id, journee_id, numero, nature, date, montant, libelle, reference, banque,
                        tiers_id, compte, mode_reglement_id, justificatif, annule_id, motif_annulation,
                        saisie_par, poste_id, created_at)
SELECT 10, caisse_id, 2, 10, nature, pg_temp.j(1), montant, 'Annul. pièce ' || numero, reference, banque,
       tiers_id, compte, mode_reglement_id, NULL, id, 'Erreur de client : c''était la Boutique AWA',
       2, 1, pg_temp.t(1, '11:20')
FROM operations WHERE id = 7;

-- …puis on la ressaisit sur le bon client
INSERT INTO operations (id, caisse_id, journee_id, numero, nature, date, montant, libelle, reference, banque,
                        tiers_id, compte, mode_reglement_id, justificatif, saisie_par, poste_id, created_at) VALUES
  (11, 1, 2, 11, 'reglement_client', pg_temp.j(1), 75000, 'Règlement facture FA00128', 'FA00128', NULL,
       2, NULL, 3, NULL, 2, 1, pg_temp.t(1, '11:22'));

INSERT INTO audit_tmp (user_id, action, entite, entite_id, avant, apres, ip, poste_id, created_at)
SELECT o.saisie_par,
       CASE WHEN o.annule_id IS NULL THEN 'operation_creee' ELSE 'operation_annulee' END,
       'operation', COALESCE(o.annule_id, o.id),
       CASE WHEN o.annule_id IS NULL THEN NULL
            ELSE (SELECT to_jsonb(a) - 'created_at' - 'updated_at' FROM operations a WHERE a.id = o.annule_id) END,
       CASE WHEN o.annule_id IS NULL THEN to_jsonb(o) - 'created_at' - 'updated_at'
            ELSE jsonb_build_object('annulation', to_jsonb(o) - 'created_at' - 'updated_at',
                                    'motif', o.motif_annulation) END,
       '192.168.1.20', o.poste_id, o.created_at
FROM operations o WHERE o.journee_id = 2;

-- Comptage : 31 x 10 000 + 1 x 2 000 + 1 x 1 000 + 1 pièce de 500 = 313 500 (il manque 500 FCFA)
INSERT INTO comptages (journee_id, type, valeur, quantite) VALUES
  (2, 'billet', 10000, 31), (2, 'billet', 2000, 1), (2, 'billet', 1000, 1), (2, 'piece', 500, 1);

UPDATE journees j SET
  statut = 'cloturee',
  theorique_especes = pg_temp.theorique(j.id),
  compte_especes = c.total,
  ecart = c.total - pg_temp.theorique(j.id),
  commentaire_ecart = 'Une pièce de 500 FCFA introuvable au comptage',
  cloturee_par = 2, cloturee_le = pg_temp.t(1, '18:10'), updated_at = pg_temp.t(1, '18:10')
FROM (SELECT journee_id, SUM(valeur * quantite) AS total FROM comptages GROUP BY journee_id) c
WHERE c.journee_id = j.id AND j.id = 2;

-- =====================================================================
-- 9. J-1, CAISSE BOUTIQUE : clôture juste et validation
-- =====================================================================

-- Comptage : 1 x 10 000 + 1 x 5 000 + 1 x 2 000 + 1 x 1 000 = 18 000
INSERT INTO comptages (journee_id, type, valeur, quantite) VALUES
  (3, 'billet', 10000, 1), (3, 'billet', 5000, 1), (3, 'billet', 2000, 1), (3, 'billet', 1000, 1);

UPDATE journees j SET
  statut = 'cloturee',
  theorique_especes = pg_temp.theorique(j.id),
  compte_especes = c.total,
  ecart = c.total - pg_temp.theorique(j.id),
  cloturee_par = 3, cloturee_le = pg_temp.t(1, '18:20'), updated_at = pg_temp.t(1, '18:20')
FROM (SELECT journee_id, SUM(valeur * quantite) AS total FROM comptages GROUP BY journee_id) c
WHERE c.journee_id = j.id AND j.id = 3;

UPDATE journees SET statut = 'validee', validee_par = 4, validee_le = pg_temp.t(1, '18:45'),
       updated_at = pg_temp.t(1, '18:45')
WHERE id = 3;
UPDATE operations SET statut = 'validee', updated_at = pg_temp.t(1, '18:45') WHERE journee_id = 3;

-- =====================================================================
-- 10. RESTE DU JOURNAL D'AUDIT : connexions, journées, transfert, poste bloqué
-- =====================================================================

INSERT INTO audit_tmp (user_id, action, entite, entite_id, avant, apres, ip, poste_id, created_at) VALUES
  -- J-2
  (4, 'connexion',        'user',    4, NULL, NULL, '192.168.1.20', 1, pg_temp.t(2, '07:52')),
  (4, 'journee_ouverte',  'journee', 1, NULL, '{"caisse_id": 1, "fond_ouverture": 50000, "fondRepris": false}', '192.168.1.20', 1, pg_temp.t(2, '07:55')),
  (4, 'deconnexion',      'user',    4, NULL, NULL, '192.168.1.20', 1, pg_temp.t(2, '07:57')),
  (2, 'connexion',        'user',    2, NULL, NULL, '192.168.1.20', 1, pg_temp.t(2, '08:00')),
  (2, 'journee_cloturee', 'journee', 1, NULL, '{"theorique_especes": 247500, "compte_especes": 247500, "ecart": 0}', '192.168.1.20', 1, pg_temp.t(2, '18:05')),
  (4, 'connexion',        'user',    4, NULL, NULL, '192.168.1.20', 1, pg_temp.t(2, '18:28')),
  (4, 'journee_validee',  'journee', 1, '{"statut": "cloturee"}', '{"statut": "validee"}', '192.168.1.20', 1, pg_temp.t(2, '18:30')),
  -- J-1
  (2, 'connexion',        'user',    2, NULL, NULL, '192.168.1.20', 1, pg_temp.t(1, '07:48')),
  (2, 'journee_ouverte',  'journee', 2, NULL, '{"caisse_id": 1, "fond_ouverture": 247500, "fondRepris": true}', '192.168.1.20', 1, pg_temp.t(1, '07:50')),
  (4, 'connexion',        'user',    4, NULL, NULL, '192.168.1.35', 2, pg_temp.t(1, '07:58')),
  (4, 'journee_ouverte',  'journee', 3, NULL, '{"caisse_id": 2, "fond_ouverture": 20000, "fondRepris": false}', '192.168.1.35', 2, pg_temp.t(1, '08:00')),
  (3, 'connexion',        'user',    3, NULL, NULL, '192.168.1.35', 2, pg_temp.t(1, '08:02')),
  (5, 'connexion',        'user',    5, NULL, NULL, '192.168.1.50', 3, pg_temp.t(1, '08:10')),
  (5, 'transfert.lot',    'transfert', 1, NULL, '{"caisse_id": 1, "nb_ecrites": 5, "nb_rattachees": 0, "nb_erreurs": 0}', '192.168.1.50', 3, pg_temp.t(1, '08:15')),
  (2, 'connexion_poste_refuse', 'user', 2, NULL, '{"login": "mkone"}', '192.168.1.77', 4, pg_temp.t(1, '13:02')),
  (2, 'journee_cloturee', 'journee', 2, NULL, '{"theorique_especes": 314000, "compte_especes": 313500, "ecart": -500}', '192.168.1.20', 1, pg_temp.t(1, '18:10')),
  (3, 'journee_cloturee', 'journee', 3, NULL, '{"theorique_especes": 18000, "compte_especes": 18000, "ecart": 0}', '192.168.1.35', 2, pg_temp.t(1, '18:20')),
  (4, 'journee_validee',  'journee', 3, '{"statut": "cloturee"}', '{"statut": "validee"}', '192.168.1.35', 2, pg_temp.t(1, '18:45'));

-- Une ligne d'audit par opération transférée
INSERT INTO audit_tmp (user_id, action, entite, entite_id, avant, apres, ip, poste_id, created_at)
SELECT 5, 'operation.transferee', 'operation', o.id, NULL,
       jsonb_build_object('rgNo', o.sage_rg_no, 'piece', o.sage_piece, 'marqueur', o.sage_marqueur),
       '192.168.1.50', 3, pg_temp.t(1, '08:15')
FROM operations o WHERE o.transfert_id = 1;

-- Versement dans le journal d'audit, du plus ancien au plus récent
INSERT INTO audit_logs (user_id, action, entite, entite_id, avant, apres, ip, poste_id, created_at)
SELECT user_id, action, entite, entite_id, avant, apres, ip, poste_id, created_at
FROM audit_tmp ORDER BY created_at, action = 'transfert.lot', entite_id;

-- Dernières connexions
UPDATE users SET derniere_connexion = pg_temp.t(1, '07:48') WHERE id = 2;
UPDATE users SET derniere_connexion = pg_temp.t(1, '08:02') WHERE id = 3;
UPDATE users SET derniere_connexion = pg_temp.t(1, '18:40') WHERE id = 4;
UPDATE users SET derniere_connexion = pg_temp.t(1, '08:10') WHERE id = 5;

-- =====================================================================
-- 11. Les compteurs automatiques (id) repartent après les données insérées
-- =====================================================================

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['caisses','collaborateurs','tiers','comptes','journaux','modes_reglement',
                           'users','postes','journees','operations','comptages','transferts','audit_logs']
  LOOP
    EXECUTE format('SELECT setval(pg_get_serial_sequence(%L, ''id''), (SELECT MAX(id) FROM %I))', t, t);
  END LOOP;
END
$$;

COMMIT;

RESET ROLE;
