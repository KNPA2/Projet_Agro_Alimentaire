import type { HttpContext } from '@adonisjs/core/http'
import SyncRun from '#models/sync_run'
import SynchroService from '#services/sage/synchro_service'
import { testerConnexion } from '#services/sage/requetes_referentiels'

export default class SynchroController {
  /** GET /api/synchro : 30 dernières synchronisations */
  async index() {
    return SyncRun.query().orderBy('debut', 'desc').limit(30)
  }

  /** POST /api/synchro : lance une synchronisation (attend la fin, quelques secondes) */
  async lancer({ auth, response }: HttpContext) {
    const enCours = await SyncRun.query().where('statut', 'en_cours').first()
    if (enCours) {
      return response.conflict({ errors: [{ message: 'Une synchronisation est déjà en cours.' }] })
    }
    const run = await SynchroService.lancer(auth.getUserOrFail())
    return run.statut === 'reussi' ? run : response.status(502).send(run)
  }

  /** GET /api/synchro/test : vérifie la connexion à la copie Sage */
  async tester() {
    return testerConnexion()
  }
}
