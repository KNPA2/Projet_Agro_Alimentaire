# caisse-sage-bdd — la base de données PostgreSQL

Ce dossier contient **la base de données seule**, indépendante de l'API.
Une fois installée, la base `caisse` existe dans PostgreSQL avec ses 18 tables et des données de démonstration.
Il n'y a pas besoin de lancer VS Code, l'API ou `node ace migration:run`.

```
caisse-sage-bdd/          ← la BASE (PostgreSQL) : ce dossier
caisse-sage-api/          ← l'API (AdonisJS) : lit et écrit dans la base
caisse-sage-front/        ← l'écran (Next.js) : appelle l'API
```

## Contenu

| Fichier | Rôle |
|---|---|
| `installer.bat` | Installe tout en un double-clic |
| `installer.sql` | Le même, depuis SQL Shell (psql) |
| `01_base_et_utilisateur.sql` | Crée l'utilisateur `caisse` (mot de passe `caisse`) et la base `caisse` |
| `02_tables.sql` | Crée les 18 tables, leurs liens, leurs contrôles et la protection du journal d'audit |
| `03_donnees_demo.sql` | Remplit la base avec des données **fictives** |
| `04_vues_presentation.sql` | 3 vues lisibles pour pgAdmin : `v_journees`, `v_journal_caisse`, `v_audit` |
| `05_requetes_presentation.sql` | Requêtes à lancer pendant la présentation (à ne pas installer) |
| `justificatifs/demo/` | Reçus fictifs des sorties de caisse |

## Installer la base

> ⚠ La base `caisse` est **supprimée puis recréée**. Arrêtez l'API avant.

**Méthode 1 :**
1. Double-cliquez `installer.bat`.
2. Tapez le mot de passe de l'utilisateur `postgres`, celui choisi à l'installation de PostgreSQL.

**Méthode 2 :**
1. Ouvrez **SQL Shell (psql)** et validez les 4 premières questions avec Entrée.
2. Tapez le mot de passe de `postgres`.
3. Tapez la commande suivante, avec des `/` dans le chemin :
   ```
   \i 'C:/Users/VOUS/Desktop/caisse-sage-bdd/installer.sql'
   ```

À la fin, un tableau affiche le nombre de lignes de chaque table.

## Voir la base dans pgAdmin

- **Les tables :** Servers > PostgreSQL 17 > Databases > **caisse** > Schemas > public > **Tables**.
  Faites un clic droit sur une table, puis **View/Edit Data** > All Rows.
- **Les vues :** elles se trouvent dans **Views** :
  - `v_journees` : les journées de caisse ;
  - `v_journal_caisse` : les opérations ;
  - `v_audit` : qui a fait quoi, depuis quel ordinateur.
- **Le schéma des tables :** faites un clic droit sur la base `caisse`, puis **ERD For Database**.
- **Les requêtes de démonstration :**
  1. Faites un clic droit sur `caisse`, puis **Query Tool**.
  2. Ouvrez `05_requetes_presentation.sql`.
  3. Sélectionnez **une** requête à la souris, puis appuyez sur **F5**.

  La partie 2 du fichier montre la base qui **refuse** une modification interdite : changer le journal d'audit, saisir un montant négatif, attribuer un n° de pièce en double, ouvrir deux journées, annuler deux fois…

## Les données de démonstration

Elles sont toutes fictives. Les dates se calent sur le jour où le script est lancé :

| Jour | Caisse | État |
|---|---|---|
| J-2 | Caisse principale | 5 opérations. Journée validée, puis **transférée vers Sage** (marqueurs `CS1-000001`…) |
| J-1 | Caisse principale | 6 opérations, dont une **annulation**. Clôturée avec un **écart de −500 FCFA**, en attente de validation |
| J-1 | Caisse boutique Plateau | 2 opérations. Clôturée sans écart et validée |
| Aujourd'hui | — | Aucune journée ouverte : à ouvrir en direct pendant la démo |

Le mot de passe de tous les comptes est `ChangezMoi2026!`.

| Login | Rôle |
|---|---|
| `admin` | administrateur |
| `mkone` | caissière, caisse principale |
| `abamba` | caissière, caisse boutique |
| `straore` | responsable de caisse : valide et rouvre les journées |
| `kyao` | comptable : transferts et rapprochements |

Il y a aussi 4 postes de travail. Le 4ᵉ est un ordinateur inconnu, **bloqué**.

## Brancher l'API sur cette base (facultatif)

Le `.env` de l'API pointe déjà sur cette base : `DB_USER=caisse`, `DB_PASSWORD=caisse`, `DB_DATABASE=caisse`.

- **Pas besoin de** `node ace migration:run` : la base est déjà à jour. Si vous la lancez quand même, elle répond « Already up to date » et ne touche à rien.
- **Pas besoin de** `node ace db:seed` non plus.
- **Pour voir les reçus fictifs** depuis l'API, copiez le dossier `justificatifs/demo` dans `caisse-sage-api/storage/justificatifs/`.

Si la connexion `admin` échoue avec « identifiants incorrects », lancez ceci dans pgAdmin (Query Tool sur `caisse`) :

```sql
DELETE FROM users WHERE login = 'admin';
```

Puis lancez `node ace db:seed` dans le dossier de l'API : elle recrée `admin` avec son propre chiffrement.

## Réinstaller

Relancez `installer.bat`. La base repart propre, avec les dates recalées sur le jour même.
