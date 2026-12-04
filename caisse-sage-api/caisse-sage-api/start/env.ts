/*
| Validation des variables d'environnement au démarrage.
| Si une variable manque, l'application refuse de démarrer avec un message clair.
*/
import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  APP_KEY: Env.schema.string(),
  APP_NAME: Env.schema.string.optional(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),
  CORS_ORIGIN: Env.schema.string.optional(),

  /* Base de l'application (PostgreSQL) */
  DB_HOST: Env.schema.string({ format: 'host' }),
  DB_PORT: Env.schema.number(),
  DB_USER: Env.schema.string(),
  DB_PASSWORD: Env.schema.string.optional(),
  DB_DATABASE: Env.schema.string(),

  /* Copie de la base Sage (SQL Server), en lecture seule à ce stade */
  SAGE_DB_HOST: Env.schema.string(),
  SAGE_DB_PORT: Env.schema.number.optional(),
  SAGE_DB_INSTANCE: Env.schema.string.optional(),
  SAGE_DB_USER: Env.schema.string(),
  SAGE_DB_PASSWORD: Env.schema.string(),
  SAGE_DB_DATABASE: Env.schema.string(),

  /* Écriture dans la COPIE Sage (étape 5). Désactivée par défaut. */
  SAGE_ECRITURE_ACTIVE: Env.schema.boolean.optional(),
  SAGE_ECRITURE_USER: Env.schema.string.optional(),
  SAGE_ECRITURE_PASSWORD: Env.schema.string.optional(),
  /* cbCreateur et cbCreationUser posés sur les lignes écrites (valeurs vues dans les captures) */
  SAGE_CB_CREATEUR: Env.schema.string.optional(),
  SAGE_CB_CREATION_USER: Env.schema.string.optional(),

  /* Postes de travail : n'accepter que les postes autorisés par l'administrateur */
  POSTES_APPROBATION: Env.schema.boolean.optional(),

  /* Documentation /docs et /redoc (par défaut : partout sauf en production) */
  DOCS_API: Env.schema.boolean.optional(),

  /* Nom de la société en tête des états imprimés */
  SOCIETE: Env.schema.string.optional(),

  /* Dossier des justificatifs (photos des dépenses) */
  JUSTIFICATIFS_DIR: Env.schema.string.optional(),
})
