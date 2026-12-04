import { defineConfig } from '@adonisjs/core/app'

export default defineConfig({
  /*
  | Commandes Ace du framework et de Lucid. Celles du dossier ./commands
  | (dont `node ace sage:sync`) sont chargées automatiquement.
  */
  commands: [() => import('@adonisjs/core/commands'), () => import('@adonisjs/lucid/commands')],

  providers: [
    () => import('@adonisjs/core/providers/app_provider'),
    () => import('@adonisjs/core/providers/hash_provider'),
    {
      file: () => import('@adonisjs/core/providers/repl_provider'),
      environment: ['repl', 'test'],
    },
    () => import('@adonisjs/core/providers/vinejs_provider'),
    () => import('@adonisjs/cors/cors_provider'),
    () => import('@adonisjs/lucid/database_provider'),
    () => import('@adonisjs/auth/auth_provider'),
  ],

  /* Fichiers copiés tels quels dans build/ : la spécification OpenAPI servie par /docs */
  metaFiles: [{ pattern: 'docs/api/openapi.*', reloadServer: false }],

  preloads: [() => import('#start/routes'), () => import('#start/kernel')],

  tests: {
    suites: [
      {
        files: ['tests/unit/**/*.spec(.ts|.js)'],
        name: 'unit',
        timeout: 2000,
      },
    ],
    forceExit: false,
  },
})
