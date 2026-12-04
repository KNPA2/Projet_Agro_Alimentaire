-- =====================================================================
--  Installe toute la base « caisse » en une fois (SQL Shell / psql).
--  Lancé par installer.bat, ou à la main dans SQL Shell :
--     \i 'C:/chemin/vers/caisse-sage-bdd/installer.sql'
--  (barres obliques / dans le chemin, même sous Windows)
-- =====================================================================

\encoding UTF8
\set ON_ERROR_STOP on
\set QUIET on

\echo '1/4  Utilisateur et base « caisse »…'
\ir 01_base_et_utilisateur.sql

\connect caisse
\encoding UTF8

\echo '2/4  Tables…'
\ir 02_tables.sql

\echo '3/4  Données de démonstration…'
\ir 03_donnees_demo.sql

\echo '4/4  Vues de lecture…'
\ir 04_vues_presentation.sql

\set QUIET off
\echo ''
\echo 'Base « caisse » prête. Contenu :'
SELECT t.table_name AS "table",
       (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I', t.table_name), false, true, '')))[1]::text::int AS lignes
FROM information_schema.tables t
WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
ORDER BY t.table_name;
