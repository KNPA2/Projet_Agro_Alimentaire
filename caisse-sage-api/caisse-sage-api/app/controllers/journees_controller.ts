import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import Journee from '#models/journee'
import Caisse from '#models/caisse'
import JourneeService, { verifierAccesCaisse } from '#services/journee_service'
import {
  clotureValidator,
  listeJourneesValidator,
  ouvertureValidator,
  rouvertureValidator,
} from '#validators/caisse'

export default class JourneesController {
  /** GET /api/journees : historique des journées (filtres caisse, statut, dates) */
  async index({ auth, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const f = await request.validateUsing(listeJourneesValidator, { data: request.qs() })
    const q = Journee.query()
      .preload('caisse')
      .preload('ouvreur')
      .preload('clotureur')
      .preload('validateur')
      .orderBy('date', 'desc')
      .orderBy('caisse_id')

    if (user.role === 'caissier') q.where('caisse_id', user.caisseId ?? 0)
    else if (f.caisseId) q.where('caisse_id', f.caisseId)
    if (f.statut) q.where('statut', f.statut)
    if (f.du) q.where('date', '>=', DateTime.fromJSDate(f.du).toISODate()!)
    if (f.au) q.where('date', '<=', DateTime.fromJSDate(f.au).toISODate()!)

    return q.paginate(f.page ?? 1, 50)
  }

  /** GET /api/caisses/:id/journee : état de la caisse pour l'écran d'ouverture et la saisie */
  async courante({ auth, params }: HttpContext) {
    const user = auth.getUserOrFail()
    const caisseId = Number(params.id)
    verifierAccesCaisse(user, caisseId)
    const caisse = await Caisse.findOrFail(caisseId)
    const journee = await JourneeService.courante(caisseId)
    const fondRepris = await JourneeService.fondRepris(caisseId)
    const derniere = await Journee.query().where('caisse_id', caisseId).orderBy('date', 'desc').first()
    return {
      caisse,
      journee,
      solde: journee ? await JourneeService.solde(journee) : null,
      fondRepris,
      derniereJournee: derniere,
    }
  }

  /** GET /api/journees/:id : détail, solde, comptage */
  async show({ auth, params }: HttpContext) {
    const user = auth.getUserOrFail()
    const journee = await Journee.query()
      .where('id', params.id)
      .preload('caisse')
      .preload('ouvreur')
      .preload('clotureur')
      .preload('validateur')
      .preload('comptages', (q) => q.orderBy('valeur', 'desc'))
      .firstOrFail()
    verifierAccesCaisse(user, journee.caisseId)
    return { journee, solde: await JourneeService.solde(journee) }
  }

  /** POST /api/journees : ouverture de caisse */
  async store({ auth, request, response }: HttpContext) {
    const { caisseId, fond } = await request.validateUsing(ouvertureValidator)
    const journee = await JourneeService.ouvrir(auth.getUserOrFail(), caisseId, fond, request.ip())
    return response.created(journee)
  }

  /** POST /api/journees/:id/cloture : comptage et clôture */
  async cloturer({ auth, params, request }: HttpContext) {
    const { comptage, commentaire } = await request.validateUsing(clotureValidator)
    return JourneeService.cloturer(auth.getUserOrFail(), Number(params.id), comptage, commentaire, request.ip())
  }

  /** POST /api/journees/:id/reouverture (responsable) */
  async rouvrir({ auth, params, request }: HttpContext) {
    const { motif } = await request.validateUsing(rouvertureValidator)
    return JourneeService.rouvrir(auth.getUserOrFail(), Number(params.id), motif, request.ip())
  }

  /** POST /api/journees/:id/validation (responsable) */
  async valider({ auth, params, request }: HttpContext) {
    return JourneeService.valider(auth.getUserOrFail(), Number(params.id), request.ip())
  }
}
