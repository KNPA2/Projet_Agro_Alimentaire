-- =====================================================================
--  CAISSE SAGE 100c — BASE DE DONNÉES POSTGRESQL
--  Script 2/4 : les tables
--
--  À exécuter dans la base « caisse » (SQL Shell, ou pgAdmin > Query Tool).
--  Les tables appartiennent à l'utilisateur « caisse », celui de l'API.
--
--  Sommaire
--    A. Types énumérés (listes de valeurs fixes)
--    B. Référentiels copiés depuis Sage   : caisses, collaborateurs, tiers,
--                                           comptes, journaux, modes_reglement
--    C. Utilisateurs et sécurité           : users, auth_access_tokens, postes
--    D. Caisse au quotidien                : journees, operations, comptages
--    E. Liaison avec Sage                  : transferts, rapprochements, sync_runs
--    F. Traçabilité                        : audit_logs (+ protection)
--    G. Registre des migrations de l'API   : adonis_schema
-- =====================================================================

SET client_encoding = 'UTF8';
SET ROLE caisse;

BEGIN;

-- =====================================================================
-- A. TYPES ÉNUMÉRÉS
-- =====================================================================

CREATE TYPE role_utilisateur AS ENUM ('caissier', 'responsable', 'comptable', 'admin');
CREATE TYPE type_tiers       AS ENUM ('client', 'fournisseur');
CREATE TYPE statut_journee   AS ENUM ('ouverte', 'cloturee', 'validee');
CREATE TYPE nature_operation AS ENUM ('reglement_client', 'reglement_fournisseur', 'entree', 'sortie');
CREATE TYPE statut_operation AS ENUM ('brouillon', 'validee', 'transferee', 'comptabilisee');
CREATE TYPE type_coupure     AS ENUM ('billet', 'piece');
CREATE TYPE statut_sync      AS ENUM ('en_cours', 'reussi', 'echec');
CREATE TYPE statut_transfert AS ENUM ('en_cours', 'termine', 'erreurs', 'echec');

-- =====================================================================
-- B. RÉFÉRENTIELS COPIÉS DEPUIS SAGE
--    Remplis par la synchronisation (node ace sage:sync), jamais saisis
--    à la main dans l'application.
-- =====================================================================

CREATE TABLE caisses (
  id               serial PRIMARY KEY,
  sage_ca_no       integer      NOT NULL CONSTRAINT caisses_sage_ca_no_unique UNIQUE,
  intitule         varchar(69)  NOT NULL,
  journal_code     varchar(6),
  sage_caissier_no integer,
  actif            boolean      NOT NULL DEFAULT true,
  synced_at        timestamptz,
  created_at       timestamptz  NOT NULL,
  updated_at       timestamptz
);
COMMENT ON TABLE  caisses IS 'Caisses, copiées depuis Sage (F_CAISSE)';
COMMENT ON COLUMN caisses.sage_ca_no IS 'N° de la caisse dans Sage (CA_No)';
COMMENT ON COLUMN caisses.journal_code IS 'Journal de trésorerie de la caisse (JO_Num)';

CREATE TABLE collaborateurs (
  id          serial PRIMARY KEY,
  sage_co_no  integer      NOT NULL CONSTRAINT collaborateurs_sage_co_no_unique UNIQUE,
  nom         varchar(69)  NOT NULL,
  prenom      varchar(69),
  actif       boolean      NOT NULL DEFAULT true,
  synced_at   timestamptz,
  created_at  timestamptz  NOT NULL,
  updated_at  timestamptz
);
COMMENT ON TABLE collaborateurs IS 'Collaborateurs Sage marqués caissiers (F_COLLABORATEUR.CO_Caissier = 1)';

CREATE TABLE tiers (
  id                serial PRIMARY KEY,
  sage_ct_num       varchar(17)  NOT NULL CONSTRAINT tiers_sage_ct_num_unique UNIQUE,
  intitule          varchar(69)  NOT NULL,
  type              type_tiers   NOT NULL,
  compte_collectif  varchar(13),
  actif             boolean      NOT NULL DEFAULT true,
  synced_at         timestamptz,
  created_at        timestamptz  NOT NULL,
  updated_at        timestamptz
);
CREATE INDEX tiers_type_actif_index ON tiers (type, actif);
COMMENT ON TABLE  tiers IS 'Clients et fournisseurs, copiés depuis Sage (F_COMPTET, CT_Type 0 et 1)';
COMMENT ON COLUMN tiers.compte_collectif IS 'Compte collectif du tiers (CG_NumPrinc), ex. 4110000';

CREATE TABLE comptes (
  id           serial PRIMARY KEY,
  sage_cg_num  varchar(13)  NOT NULL CONSTRAINT comptes_sage_cg_num_unique UNIQUE,
  intitule     varchar(69)  NOT NULL,
  actif        boolean      NOT NULL DEFAULT true,
  synced_at    timestamptz,
  created_at   timestamptz  NOT NULL,
  updated_at   timestamptz
);
COMMENT ON TABLE comptes IS 'Plan comptable (comptes de détail), copié depuis Sage (F_COMPTEG, CG_Type = 0)';

CREATE TABLE journaux (
  id                 serial PRIMARY KEY,
  sage_jo_num        varchar(6)   NOT NULL CONSTRAINT journaux_sage_jo_num_unique UNIQUE,
  intitule           varchar(35)  NOT NULL,
  type               smallint     NOT NULL,
  compte_tresorerie  varchar(13),
  actif              boolean      NOT NULL DEFAULT true,
  synced_at          timestamptz,
  created_at         timestamptz  NOT NULL,
  updated_at         timestamptz
);
COMMENT ON TABLE  journaux IS 'Journaux comptables, copiés depuis Sage (F_JOURNAUX)';
COMMENT ON COLUMN journaux.type IS 'JO_Type : 0 achats, 1 ventes, 2 trésorerie, 3 général, 4 situation';

CREATE TABLE modes_reglement (
  id           serial PRIMARY KEY,
  sage_indice  smallint     NOT NULL CONSTRAINT modes_reglement_sage_indice_unique UNIQUE,
  intitule     varchar(35)  NOT NULL,
  code         varchar(17),
  especes      boolean      NOT NULL DEFAULT false,
  actif        boolean      NOT NULL DEFAULT true,
  synced_at    timestamptz,
  created_at   timestamptz  NOT NULL,
  updated_at   timestamptz
);
COMMENT ON TABLE  modes_reglement IS 'Modes de règlement, copiés depuis Sage (P_REGLEMENT)';
COMMENT ON COLUMN modes_reglement.sage_indice IS 'Valeur écrite dans F_CREGLEMENT.N_Reglement';
COMMENT ON COLUMN modes_reglement.especes IS 'Vrai si le mode compte dans le tiroir de caisse (réglé par l''administrateur)';

-- =====================================================================
-- C. UTILISATEURS ET SÉCURITÉ
-- =====================================================================

CREATE TABLE users (
  id                  serial PRIMARY KEY,
  login               varchar(50)       NOT NULL CONSTRAINT users_login_unique UNIQUE,
  nom                 varchar(120)      NOT NULL,
  password            varchar(255)      NOT NULL,
  role                role_utilisateur  NOT NULL DEFAULT 'caissier',
  caisse_id           integer CONSTRAINT users_caisse_id_foreign
                        REFERENCES caisses (id) ON DELETE SET NULL,
  collaborateur_id    integer CONSTRAINT users_collaborateur_id_foreign
                        REFERENCES collaborateurs (id) ON DELETE SET NULL,
  actif               boolean           NOT NULL DEFAULT true,
  derniere_connexion  timestamptz,
  created_at          timestamptz       NOT NULL,
  updated_at          timestamptz
);
COMMENT ON TABLE  users IS 'Utilisateurs de l''application : caissiers, responsables, comptables, administrateurs';
COMMENT ON COLUMN users.password IS 'Mot de passe chiffré (scrypt) : jamais en clair';
COMMENT ON COLUMN users.caisse_id IS 'Caisse habituelle d''un caissier : il ne voit et ne saisit que sur elle';
COMMENT ON COLUMN users.collaborateur_id IS 'Caissier Sage correspondant (CO_No), utilisé au transfert';

CREATE TABLE auth_access_tokens (
  id            serial PRIMARY KEY,
  tokenable_id  integer       NOT NULL CONSTRAINT auth_access_tokens_tokenable_id_foreign
                  REFERENCES users (id) ON DELETE CASCADE,
  type          varchar(255)  NOT NULL,
  name          varchar(255),
  hash          varchar(255)  NOT NULL,
  abilities     text          NOT NULL,
  created_at    timestamptz,
  updated_at    timestamptz,
  last_used_at  timestamptz,
  expires_at    timestamptz
);
COMMENT ON TABLE auth_access_tokens IS 'Jetons de connexion (12 h). Seule l''empreinte du jeton est gardée.';

CREATE TABLE postes (
  id               serial PRIMARY KEY,
  identifiant      uuid          NOT NULL CONSTRAINT postes_identifiant_unique UNIQUE,
  nom              varchar(60),
  nom_machine      varchar(255),
  derniere_ip      varchar(45),
  navigateur       varchar(255),
  autorise         boolean       NOT NULL DEFAULT true,
  dernier_user_id  integer CONSTRAINT postes_dernier_user_id_foreign REFERENCES users (id),
  premiere_vue     timestamptz   NOT NULL,
  derniere_vue     timestamptz   NOT NULL,
  created_at       timestamptz   NOT NULL,
  updated_at       timestamptz
);
COMMENT ON TABLE  postes IS 'Postes de travail : chaque navigateur reçoit un identifiant permanent (en-tête X-Poste)';
COMMENT ON COLUMN postes.nom IS 'Nom donné par l''administrateur, ex. « Caisse boutique 1 »';
COMMENT ON COLUMN postes.nom_machine IS 'Nom de l''ordinateur retrouvé par le DNS à partir de l''adresse IP';
COMMENT ON COLUMN postes.autorise IS 'Faux = poste bloqué par l''administrateur';

-- =====================================================================
-- D. CAISSE AU QUOTIDIEN
-- =====================================================================

CREATE TABLE journees (
  id                 serial PRIMARY KEY,
  caisse_id          integer         NOT NULL CONSTRAINT journees_caisse_id_foreign REFERENCES caisses (id),
  date               date            NOT NULL,
  statut             statut_journee  NOT NULL DEFAULT 'ouverte',
  -- Ouverture : le fond est repris du comptage de la dernière clôture
  fond_ouverture     bigint          NOT NULL DEFAULT 0,
  ouverte_par        integer         NOT NULL CONSTRAINT journees_ouverte_par_foreign REFERENCES users (id),
  ouverte_le         timestamptz     NOT NULL,
  -- Clôture
  theorique_especes  bigint,
  compte_especes     bigint,
  ecart              bigint,
  commentaire_ecart  text,
  cloturee_par       integer CONSTRAINT journees_cloturee_par_foreign REFERENCES users (id),
  cloturee_le        timestamptz,
  -- Validation par le responsable : verrouille la journée
  validee_par        integer CONSTRAINT journees_validee_par_foreign REFERENCES users (id),
  validee_le         timestamptz,
  created_at         timestamptz     NOT NULL,
  updated_at         timestamptz,
  CONSTRAINT journees_caisse_id_date_unique UNIQUE (caisse_id, date)
);
-- Une seule journée ouverte à la fois par caisse
CREATE UNIQUE INDEX journees_une_ouverte_par_caisse ON journees (caisse_id) WHERE statut = 'ouverte';
COMMENT ON TABLE  journees IS 'Journées de caisse : ouverture, clôture avec comptage, validation';
COMMENT ON COLUMN journees.theorique_especes IS 'Fond + entrées espèces - sorties espèces (calculé à la clôture)';
COMMENT ON COLUMN journees.ecart IS 'Compté - théorique. Négatif = il manque de l''argent';

CREATE TABLE transferts (
  id             serial PRIMARY KEY,
  lance_par      integer CONSTRAINT transferts_lance_par_foreign REFERENCES users (id),
  statut         statut_transfert  NOT NULL,
  caisse_id      integer CONSTRAINT transferts_caisse_id_foreign REFERENCES caisses (id),
  du             date,
  au             date,
  nb_ecrites     integer  NOT NULL DEFAULT 0,
  nb_rattachees  integer  NOT NULL DEFAULT 0,
  nb_erreurs     integer  NOT NULL DEFAULT 0,
  detail         jsonb,
  message        text,
  debut          timestamptz NOT NULL,
  fin            timestamptz
);
COMMENT ON TABLE  transferts IS 'Lots de transfert vers Sage (un lot = un clic « Transférer » ou une commande)';
COMMENT ON COLUMN transferts.nb_rattachees IS 'Lignes déjà présentes dans Sage (marqueur retrouvé) : rattachées sans nouvelle écriture';

CREATE TABLE operations (
  id                 serial PRIMARY KEY,
  -- Identifiant unique, réutilisé au transfert vers Sage pour éviter tout doublon
  uuid               uuid              NOT NULL DEFAULT gen_random_uuid()
                       CONSTRAINT operations_uuid_unique UNIQUE,
  caisse_id          integer           NOT NULL CONSTRAINT operations_caisse_id_foreign REFERENCES caisses (id),
  journee_id         integer           NOT NULL CONSTRAINT operations_journee_id_foreign REFERENCES journees (id),
  numero             integer           NOT NULL,
  nature             nature_operation  NOT NULL,
  date               date              NOT NULL,
  montant            bigint            NOT NULL,
  libelle            varchar(69)       NOT NULL,
  reference          varchar(17),
  banque             varchar(35),
  tiers_id           integer CONSTRAINT operations_tiers_id_foreign REFERENCES tiers (id),
  compte             varchar(13),
  mode_reglement_id  integer           NOT NULL CONSTRAINT operations_mode_reglement_id_foreign
                       REFERENCES modes_reglement (id),
  justificatif       varchar(255),
  statut             statut_operation  NOT NULL DEFAULT 'brouillon',
  -- Annulation : cette opération annule l'opération « annule_id »
  annule_id          integer CONSTRAINT operations_annule_id_unique UNIQUE
                       CONSTRAINT operations_annule_id_foreign REFERENCES operations (id),
  motif_annulation   text,
  saisie_par         integer           NOT NULL CONSTRAINT operations_saisie_par_foreign REFERENCES users (id),
  poste_id           integer CONSTRAINT operations_poste_id_foreign REFERENCES postes (id),
  -- Rempli par le connecteur Sage au transfert
  sage_rg_no         integer,
  sage_cbmarq        integer CONSTRAINT operations_sage_cbmarq_unique UNIQUE,
  sage_piece         varchar(13),
  sage_marqueur      varchar(17) CONSTRAINT operations_sage_marqueur_unique UNIQUE,
  transfert_id       integer CONSTRAINT operations_transfert_id_foreign REFERENCES transferts (id),
  transfert_erreur   text,
  transferee_le      timestamptz,
  sage_ec_no         integer,
  comptabilisee_le   timestamptz,
  created_at         timestamptz       NOT NULL,
  updated_at         timestamptz,
  CONSTRAINT operations_caisse_id_numero_unique UNIQUE (caisse_id, numero),
  CONSTRAINT operations_montant_positif CHECK (montant > 0)
);
CREATE INDEX operations_journee_id_index ON operations (journee_id);
CREATE INDEX operations_statut_index ON operations (statut);
COMMENT ON TABLE  operations IS 'Opérations de caisse. Jamais effacées : une annulation crée une opération inverse (contre-passation)';
COMMENT ON COLUMN operations.numero IS 'N° de pièce interne, continu par caisse';
COMMENT ON COLUMN operations.montant IS 'Montant en FCFA, toujours positif : le sens vient de la nature';
COMMENT ON COLUMN operations.statut IS 'brouillon → validée → transférée → comptabilisée';
COMMENT ON COLUMN operations.sage_rg_no IS 'RG_No de la ligne écrite dans F_CREGLEMENT';
COMMENT ON COLUMN operations.sage_marqueur IS 'Valeur écrite dans RG_Reference (CS<caisse>-<numéro>) : anti-doublon';

CREATE TABLE comptages (
  id          serial PRIMARY KEY,
  journee_id  integer       NOT NULL CONSTRAINT comptages_journee_id_foreign
                REFERENCES journees (id) ON DELETE CASCADE,
  type        type_coupure  NOT NULL,
  valeur      integer       NOT NULL,
  quantite    integer       NOT NULL,
  CONSTRAINT comptages_journee_id_type_valeur_unique UNIQUE (journee_id, type, valeur),
  CONSTRAINT comptages_quantite_positive CHECK (quantite >= 0)
);
COMMENT ON TABLE comptages IS 'Comptage des billets et pièces FCFA à la clôture';

-- =====================================================================
-- E. LIAISON AVEC SAGE
-- =====================================================================

CREATE TABLE rapprochements (
  id                  serial PRIMARY KEY,
  lance_par           integer CONSTRAINT rapprochements_lance_par_foreign REFERENCES users (id),
  caisse_id           integer CONSTRAINT rapprochements_caisse_id_foreign REFERENCES caisses (id),
  du                  date     NOT NULL,
  au                  date     NOT NULL,
  total_application   bigint   NOT NULL DEFAULT 0,
  total_sage          bigint   NOT NULL DEFAULT 0,
  total_comptabilite  bigint   NOT NULL DEFAULT 0,
  equilibre           boolean  NOT NULL,
  nb_comptabilisees   integer  NOT NULL DEFAULT 0,
  detail              jsonb,
  created_at          timestamptz NOT NULL
);
COMMENT ON TABLE rapprochements IS 'Historique des rapprochements application / F_CREGLEMENT / F_ECRITUREC';

CREATE TABLE sync_runs (
  id         serial PRIMARY KEY,
  lance_par  integer CONSTRAINT sync_runs_lance_par_foreign REFERENCES users (id),
  statut     statut_sync  NOT NULL,
  detail     jsonb,
  message    text,
  debut      timestamptz  NOT NULL,
  fin        timestamptz
);
COMMENT ON TABLE sync_runs IS 'Historique des synchronisations des référentiels depuis Sage';

-- =====================================================================
-- F. TRAÇABILITÉ
-- =====================================================================

CREATE TABLE audit_logs (
  id          bigserial PRIMARY KEY,
  user_id     integer CONSTRAINT audit_logs_user_id_foreign REFERENCES users (id),
  action      varchar(60)  NOT NULL,
  entite      varchar(40)  NOT NULL,
  entite_id   integer,
  avant       jsonb,
  apres       jsonb,
  ip          varchar(45),
  poste_id    integer CONSTRAINT audit_logs_poste_id_foreign REFERENCES postes (id),
  created_at  timestamptz  NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX audit_logs_entite_entite_id_index ON audit_logs (entite, entite_id);
CREATE INDEX audit_logs_created_at_index ON audit_logs (created_at);
CREATE INDEX audit_logs_poste_id_index ON audit_logs (poste_id);
COMMENT ON TABLE  audit_logs IS 'Journal d''audit : qui a fait quoi, quand, depuis quel poste, avec l''état avant et après';

-- Le journal d'audit ne se modifie pas et ne s'efface pas
CREATE OR REPLACE FUNCTION audit_logs_lecture_seule() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Le journal d''audit ne peut pas être modifié';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_pas_de_modification
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION audit_logs_lecture_seule();

-- =====================================================================
-- G. REGISTRE DES MIGRATIONS DE L'API
--    L'API (AdonisJS) note ici ce qu'elle a déjà créé. On y inscrit les
--    17 migrations : « node ace migration:run » saura que la base est
--    déjà prête et ne touchera à rien.
-- =====================================================================

CREATE TABLE adonis_schema (
  id              serial PRIMARY KEY,
  name            varchar(255) NOT NULL,
  batch           integer      NOT NULL,
  migration_time  timestamptz  DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE adonis_schema_versions (
  version integer NOT NULL
);
INSERT INTO adonis_schema_versions (version) VALUES (2);

INSERT INTO adonis_schema (name, batch) VALUES
  ('database/migrations/1764500000001_create_caisses_table', 1),
  ('database/migrations/1764500000002_create_collaborateurs_table', 1),
  ('database/migrations/1764500000003_create_users_table', 1),
  ('database/migrations/1764500000004_create_access_tokens_table', 1),
  ('database/migrations/1764500000005_create_tiers_table', 1),
  ('database/migrations/1764500000006_create_comptes_table', 1),
  ('database/migrations/1764500000007_create_journaux_table', 1),
  ('database/migrations/1764500000008_create_modes_reglement_table', 1),
  ('database/migrations/1764500000009_create_journees_table', 1),
  ('database/migrations/1764500000010_create_operations_table', 1),
  ('database/migrations/1764500000011_create_comptages_table', 1),
  ('database/migrations/1764500000012_create_audit_logs_table', 1),
  ('database/migrations/1764500000013_create_sync_runs_table', 1),
  ('database/migrations/1764500000014_create_transferts_table', 1),
  ('database/migrations/1764500000015_alter_operations_transfert', 1),
  ('database/migrations/1764500000016_create_rapprochements_table', 1),
  ('database/migrations/1764500000017_create_postes_table', 1);

COMMIT;

RESET ROLE;
