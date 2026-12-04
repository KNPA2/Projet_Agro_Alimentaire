-- =====================================================================
--  CAISSE SAGE 100c — BASE DE DONNÉES POSTGRESQL
--  Script 1/4 : l'utilisateur « caisse » et la base « caisse »
--
--  À exécuter connecté en « postgres », depuis SQL Shell (psql).
--  (pgAdmin refuse DROP/CREATE DATABASE dans un script de plusieurs lignes.)
--
--  ATTENTION : la base « caisse » est supprimée puis recréée.
--  Tout ce qu'elle contenait est perdu.
-- =====================================================================

SET client_encoding = 'UTF8';

-- L'utilisateur avec lequel l'API se connecte (DB_USER / DB_PASSWORD du .env)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'caisse') THEN
    CREATE ROLE caisse LOGIN PASSWORD 'caisse';
  ELSE
    ALTER ROLE caisse LOGIN PASSWORD 'caisse';
  END IF;
END
$$;

-- On repart d'une base vide (FORCE ferme les connexions ouvertes, par exemple l'API)
DROP DATABASE IF EXISTS caisse WITH (FORCE);

CREATE DATABASE caisse
  OWNER caisse
  ENCODING 'UTF8'
  TEMPLATE template0;

COMMENT ON DATABASE caisse IS 'Application de caisse connectée à Sage 100c (remplace la SCD)';
