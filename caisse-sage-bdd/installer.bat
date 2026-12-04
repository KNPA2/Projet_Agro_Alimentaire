@echo off
chcp 65001 > nul
setlocal

REM =====================================================================
REM  Installe la base PostgreSQL « caisse » (tables + données de démo).
REM  Double-cliquez ce fichier. Le mot de passe demandé est celui de
REM  l'utilisateur « postgres », choisi à l'installation de PostgreSQL.
REM  ATTENTION : une base « caisse » existante est supprimée et recréée.
REM =====================================================================

set "PSQL="
for %%V in (18 17 16 15) do (
  if not defined PSQL if exist "C:\Program Files\PostgreSQL\%%V\bin\psql.exe" set "PSQL=C:\Program Files\PostgreSQL\%%V\bin\psql.exe"
)
if not defined PSQL (
  echo psql.exe introuvable dans C:\Program Files\PostgreSQL\
  echo Lancez plutot SQL Shell ^(psql^) et tapez :
  echo    \i 'C:/chemin/vers/caisse-sage-bdd/installer.sql'
  pause
  exit /b 1
)

echo.
echo  La base "caisse" va etre SUPPRIMEE puis recreee avec les donnees de demonstration.
echo  Arretez l'API avant de continuer.
echo.
pause

set PGCLIENTENCODING=UTF8
cd /d "%~dp0"
"%PSQL%" -h localhost -p 5432 -U postgres -d postgres -f installer.sql

echo.
if errorlevel 1 (
  echo  ECHEC : lisez le message d'erreur ci-dessus.
) else (
  echo  Termine. Ouvrez pgAdmin : Servers ^> PostgreSQL ^> Databases ^> caisse
)
echo.
pause
