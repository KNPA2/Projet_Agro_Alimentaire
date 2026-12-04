/*
| Routes de l'API. Tout est sous /api ; tout sauf la connexion exige un jeton.
|
| Rôles : caissier < responsable ; comptable (lecture et audit) ; admin (tout).
*/
import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import env from '#start/env'

const AuthController = () => import('#controllers/auth_controller')
const UsersController = () => import('#controllers/users_controller')
const ReferentielsController = () => import('#controllers/referentiels_controller')
const JourneesController = () => import('#controllers/journees_controller')
const OperationsController = () => import('#controllers/operations_controller')
const SynchroController = () => import('#controllers/synchro_controller')
const AuditController = () => import('#controllers/audit_controller')
const RapportsController = () => import('#controllers/rapports_controller')
const SageController = () => import('#controllers/sage_controller')
const PostesController = () => import('#controllers/postes_controller')
const DocsController = () => import('#controllers/docs_controller')

router.get('/', () => ({ application: 'caisse-sage-api', etat: 'ok', documentation: '/docs' }))

/*
| Documentation de l'API (Swagger, Redoc, spécification OpenAPI).
| Active par défaut, sauf en production où il faut DOCS_API=true.
*/
if (env.get('DOCS_API') ?? env.get('NODE_ENV') !== 'production') {
  router.get('docs', [DocsController, 'swagger'])
  router.get('redoc', [DocsController, 'redoc'])
  router.get('openapi.json', [DocsController, 'json'])
  router.get('openapi.yaml', [DocsController, 'yaml'])
}

router
  .group(() => {
    router.post('auth/login', [AuthController, 'login'])

    router
      .group(() => {
        /* Session */
        router.get('auth/me', [AuthController, 'me'])
        router.post('auth/logout', [AuthController, 'logout'])
        router.post('auth/mot-de-passe', [AuthController, 'changerMotDePasse'])
        router.get('poste', [AuthController, 'poste'])

        /* Référentiels (copiés de Sage) */
        router.get('parametres', [ReferentielsController, 'parametres'])
        router.get('caisses', [ReferentielsController, 'caisses'])
        router.get('caisses/:id/journee', [JourneesController, 'courante']).where('id', router.matchers.number())
        router.get('tiers', [ReferentielsController, 'tiers'])
        router.get('comptes', [ReferentielsController, 'comptes'])
        router.get('modes-reglement', [ReferentielsController, 'modes'])
        router.get('journaux', [ReferentielsController, 'journaux'])

        /* Journées */
        router.get('journees', [JourneesController, 'index'])
        router.get('journees/:id', [JourneesController, 'show']).where('id', router.matchers.number())
        router
          .post('journees', [JourneesController, 'store'])
          .use(middleware.role({ roles: ['caissier', 'responsable', 'admin'] }))
        router
          .post('journees/:id/cloture', [JourneesController, 'cloturer'])
          .use(middleware.role({ roles: ['caissier', 'responsable', 'admin'] }))
        router
          .post('journees/:id/reouverture', [JourneesController, 'rouvrir'])
          .use(middleware.role({ roles: ['responsable', 'admin'] }))
        router
          .post('journees/:id/validation', [JourneesController, 'valider'])
          .use(middleware.role({ roles: ['responsable', 'admin'] }))

        /* Opérations */
        router.get('operations', [OperationsController, 'index'])
        router.get('operations/:id', [OperationsController, 'show']).where('id', router.matchers.number())
        router.get('operations/:id/justificatif', [OperationsController, 'justificatif'])
        router
          .group(() => {
            router.post('operations', [OperationsController, 'store'])
            router.put('operations/:id', [OperationsController, 'update'])
            router.post('operations/:id/annulation', [OperationsController, 'annuler'])
          })
          .use(middleware.role({ roles: ['caissier', 'responsable', 'admin'] }))

        /* Étape 4 — Rapports (un caissier ne voit que sa caisse) ; ?format=pdf|xlsx pour l'export */
        router.get('rapports/journal', [RapportsController, 'journal'])
        router.get('rapports/recapitulatif', [RapportsController, 'recapitulatif'])

        /* Étape 5 — Transfert vers Sage et rapprochement */
        router
          .group(() => {
            router.get('sage/etat', [SageController, 'etat'])
            router.get('sage/a-transferer', [SageController, 'aTransferer'])
            router.get('sage/transferts', [SageController, 'transferts'])
            router.get('sage/transferts/:id', [SageController, 'transfert']).where('id', router.matchers.number())
            router.get('sage/rapprochements', [SageController, 'rapprochements'])
            router.get('sage/rapprochements/:id', [SageController, 'rapprochement']).where('id', router.matchers.number())
            router.post('sage/rapprochements', [SageController, 'rapprocher'])
          })
          .use(middleware.role({ roles: ['responsable', 'comptable', 'admin'] }))
        router
          .group(() => {
            router.post('sage/transferts', [SageController, 'transferer'])
            router.get('sage/comparaison', [SageController, 'comparer'])
          })
          .use(middleware.role({ roles: ['comptable', 'admin'] }))

        /* Audit et postes de travail : qui a fait quoi, depuis quel ordinateur */
        router
          .group(() => {
            router.get('audit', [AuditController, 'index'])
            router.get('postes', [PostesController, 'index'])
          })
          .use(middleware.role({ roles: ['responsable', 'comptable', 'admin'] }))
        router
          .patch('postes/:id', [PostesController, 'update'])
          .where('id', router.matchers.number())
          .use(middleware.role({ roles: ['admin'] }))

        /* Administration */
        router
          .group(() => {
            router.get('utilisateurs', [UsersController, 'index'])
            router.post('utilisateurs', [UsersController, 'store'])
            router.put('utilisateurs/:id', [UsersController, 'update'])
            router.get('collaborateurs', [ReferentielsController, 'collaborateurs'])
            router.patch('modes-reglement/:id', [ReferentielsController, 'modifierMode'])
            router.get('synchro', [SynchroController, 'index'])
            router.post('synchro', [SynchroController, 'lancer'])
            router.get('synchro/test', [SynchroController, 'tester'])
          })
          .use(middleware.role({ roles: ['admin'] }))
      })
      .use(middleware.auth())
  })
  .prefix('/api')
