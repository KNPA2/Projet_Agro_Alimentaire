import env from '#start/env'
import { defineConfig } from '@adonisjs/lucid'

/*
| Deux connexions :
|  - `pg`   : la base de l'application (PostgreSQL), connexion par défaut ;
|  - `sage` : la COPIE de la base Sage 100c (SQL Server), utilisée en lecture seule
|            par la synchronisation des référentiels et le rapprochement ;
|  - `sage_ecriture` : la même COPIE, avec un utilisateur qui a le droit d'écrire.
|            Utilisée seulement par le connecteur (transfert, test de numérotation),
|            et seulement si SAGE_ECRITURE_ACTIVE=true.
*/
const dbConfig = defineConfig({
  connection: 'pg',
  connections: {
    pg: {
      client: 'pg',
      connection: {
        host: env.get('DB_HOST'),
        port: env.get('DB_PORT'),
        user: env.get('DB_USER'),
        password: env.get('DB_PASSWORD'),
        database: env.get('DB_DATABASE'),
      },
      migrations: {
        naturalSort: true,
        paths: ['database/migrations'],
      },
    },

    sage: {
      client: 'mssql',
      connection: {
        server: env.get('SAGE_DB_HOST'),
        port: env.get('SAGE_DB_INSTANCE') ? undefined : (env.get('SAGE_DB_PORT') ?? 1433),
        user: env.get('SAGE_DB_USER'),
        password: env.get('SAGE_DB_PASSWORD'),
        database: env.get('SAGE_DB_DATABASE'),
        options: {
          instanceName: env.get('SAGE_DB_INSTANCE') || undefined,
          encrypt: false,
          trustServerCertificate: true,
          readOnlyIntent: true,
        },
      },
      pool: { min: 0, max: 2 },
    },

    sage_ecriture: {
      client: 'mssql',
      connection: {
        server: env.get('SAGE_DB_HOST'),
        port: env.get('SAGE_DB_INSTANCE') ? undefined : (env.get('SAGE_DB_PORT') ?? 1433),
        user: env.get('SAGE_ECRITURE_USER') ?? '',
        password: env.get('SAGE_ECRITURE_PASSWORD') ?? '',
        database: env.get('SAGE_DB_DATABASE'),
        options: {
          instanceName: env.get('SAGE_DB_INSTANCE') || undefined,
          encrypt: false,
          trustServerCertificate: true,
        },
      },
      /* Le test de numérotation ouvre plusieurs connexions en parallèle */
      pool: { min: 0, max: 10 },
    },
  },
})

export default dbConfig
