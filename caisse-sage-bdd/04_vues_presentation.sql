-- =====================================================================
--  CAISSE SAGE 100c — BASE DE DONNÉES POSTGRESQL
--  Script 4/4 : vues de lecture pour pgAdmin
--
--  Une vue est une requête enregistrée qui se lit comme une table.
--  Ces vues ne servent qu'à consulter la base facilement (pgAdmin >
--  caisse > Schemas > public > Views > clic droit > View/Edit Data).
--  L'API ne les utilise pas.
-- =====================================================================

SET client_encoding = 'UTF8';
SET ROLE caisse;

BEGIN;

-- Journal de caisse : une ligne par opération, montant rangé en entrée ou en sortie
CREATE VIEW v_journal_caisse AS
SELECT
  c.intitule                                   AS caisse,
  o.date,
  o.numero                                     AS piece,
  CASE o.nature
    WHEN 'reglement_client'      THEN 'Règlement client'
    WHEN 'reglement_fournisseur' THEN 'Règlement fournisseur'
    WHEN 'entree'                THEN 'Entrée de caisse'
    WHEN 'sortie'                THEN 'Sortie de caisse'
  END                                          AS nature,
  o.libelle,
  COALESCE(t.sage_ct_num || ' ' || t.intitule, o.compte || ' ' || cg.intitule) AS tiers_ou_compte,
  m.intitule                                   AS mode,
  CASE WHEN (o.nature IN ('reglement_client', 'entree')) = (o.annule_id IS NULL)
       THEN o.montant END                      AS entree,
  CASE WHEN (o.nature IN ('reglement_client', 'entree')) <> (o.annule_id IS NULL)
       THEN o.montant END                      AS sortie,
  o.statut,
  CASE WHEN o.annule_id IS NOT NULL THEN 'annule la pièce ' || a.numero
       WHEN EXISTS (SELECT 1 FROM operations x WHERE x.annule_id = o.id) THEN 'annulée'
  END                                          AS annulation,
  u.nom                                        AS saisie_par,
  p.nom                                        AS poste,
  o.sage_marqueur
FROM operations o
JOIN caisses c               ON c.id = o.caisse_id
JOIN modes_reglement m       ON m.id = o.mode_reglement_id
JOIN users u                 ON u.id = o.saisie_par
LEFT JOIN tiers t            ON t.id = o.tiers_id
LEFT JOIN comptes cg         ON cg.sage_cg_num = o.compte
LEFT JOIN operations a       ON a.id = o.annule_id
LEFT JOIN postes p           ON p.id = o.poste_id
ORDER BY c.intitule, o.numero;

COMMENT ON VIEW v_journal_caisse IS 'Lecture : journal de caisse, une ligne par opération';

-- Journées : ouverture, clôture, écart, validation
CREATE VIEW v_journees AS
SELECT
  j.id,
  c.intitule              AS caisse,
  j.date,
  j.statut,
  j.fond_ouverture,
  (SELECT COUNT(*) FROM operations o WHERE o.journee_id = j.id) AS nb_operations,
  j.theorique_especes,
  j.compte_especes,
  j.ecart,
  j.commentaire_ecart,
  uo.nom                  AS ouverte_par,
  uc.nom                  AS cloturee_par,
  uv.nom                  AS validee_par
FROM journees j
JOIN caisses c       ON c.id = j.caisse_id
JOIN users uo        ON uo.id = j.ouverte_par
LEFT JOIN users uc   ON uc.id = j.cloturee_par
LEFT JOIN users uv   ON uv.id = j.validee_par
ORDER BY j.date, c.intitule;

COMMENT ON VIEW v_journees IS 'Lecture : journées de caisse avec fond, théorique, compté, écart';

-- Journal d'audit lisible : qui, quoi, quand, depuis quel ordinateur
CREATE VIEW v_audit AS
SELECT
  a.id,
  to_char(a.created_at AT TIME ZONE 'Africa/Abidjan', 'DD/MM/YYYY HH24:MI') AS quand,
  COALESCE(u.nom, '—')                        AS utilisateur,
  a.action,
  a.entite || COALESCE(' n° ' || a.entite_id, '') AS sur,
  COALESCE(p.nom, p.nom_machine, 'Poste inconnu') AS poste,
  a.ip
FROM audit_logs a
LEFT JOIN users u  ON u.id = a.user_id
LEFT JOIN postes p ON p.id = a.poste_id
ORDER BY a.id;

COMMENT ON VIEW v_audit IS 'Lecture : journal d''audit avec utilisateur et poste de travail';

COMMIT;

RESET ROLE;
