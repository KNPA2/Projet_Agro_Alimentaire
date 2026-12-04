import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import sageConfig from '#config/sage'
import Transfert from '#models/transfert'
import Rapprochement from '#models/rapprochement'
import TransfertService from '#services/sage/transfert_service'
import RapprochementService from '#services/sage/rapprochement_service'
import ComparaisonService from '#services/sage/comparaison_service'
import { comparaisonValidator, rapprochementValidator, transfertValidator } from '#validators/caisse'
import { RegleMetierError } from '#domain/types'
import { ErreurTransfert } from '#domain/sage_creglement'
import { DIFFERENCES_ATTENDUES } from '#domain/comparaison'

const iso = (d?: Date) => (d ? DateTime.fromJSDate(d).toISODate()! : undefined)

/** Les erreurs du connecteur deviennent des erreurs métier (HTTP 422) */
async function metier<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof ErreurTransfert) throw new RegleMetierError(e.message, e.code)
    throw e
  }
}

export default class SageController {
  /** GET /api/sage/etat : l'écriture est-elle active ? combien d'opérations attendent ? */
  async etat({ request }: HttpContext) {
    const caisseId = request.input('caisseId') ? Number(request.input('caisseId')) : undefined
    const enAttente = await TransfertService.aTransferer({ caisseId })
    return {
      ecritureActive: sageConfig.ecritureActive,
      parametres: sageConfig.ligne,
      enAttente: enAttente.length,
      montantEnAttente: enAttente.reduce((s, o) => s + (o.annuleId ? -o.montant : o.montant), 0),
      differencesAttendues: DIFFERENCES_ATTENDUES,
    }
  }

  /** GET /api/sage/a-transferer : opérations prêtes, avec la ligne qui serait écrite */
  async aTransferer({ request }: HttpContext) {
    const f = await request.validateUsing(transfertValidator, { data: request.qs() })
    const ops = await TransfertService.aTransferer({ caisseId: f.caisseId, du: iso(f.du), au: iso(f.au) })
    return ops.map((o) => o.serialize())
  }

  /** POST /api/sage/transferts */
  async transferer({ auth, request, response }: HttpContext) {
    const f = await request.validateUsing(transfertValidator)
    const lot = await metier(() =>
      TransfertService.lancer(
        auth.getUserOrFail(),
        { caisseId: f.caisseId, du: iso(f.du), au: iso(f.au), operationIds: f.operationIds },
        request.ip()
      )
    )
    return response.created(lot)
  }

  /** GET /api/sage/transferts : historique des lots */
  async transferts() {
    return Transfert.query().orderBy('id', 'desc').limit(50)
  }

  async transfert({ params }: HttpContext) {
    return Transfert.findOrFail(params.id)
  }

  /** POST /api/sage/rapprochements */
  async rapprocher({ auth, request, response }: HttpContext) {
    const f = await request.validateUsing(rapprochementValidator)
    const r = await metier(() =>
      RapprochementService.lancer(auth.getUserOrFail(), { caisseId: f.caisseId, du: iso(f.du)!, au: iso(f.au)! }, request.ip())
    )
    return response.created(r)
  }

  async rapprochements() {
    return Rapprochement.query().select('id', 'lance_par', 'caisse_id', 'du', 'au', 'total_application', 'total_sage', 'total_comptabilite', 'equilibre', 'nb_comptabilisees', 'created_at').orderBy('id', 'desc').limit(50)
  }

  async rapprochement({ params }: HttpContext) {
    return Rapprochement.findOrFail(params.id)
  }

  /** GET /api/sage/comparaison?reference=&obtenu=  ou  ?operation= */
  async comparer({ request }: HttpContext) {
    const f = await request.validateUsing(comparaisonValidator, { data: request.qs() })
    if (f.operation) return ComparaisonService.operation(f.operation)
    if (f.reference && f.obtenu) return ComparaisonService.deuxLignes(f.reference, f.obtenu)
    throw new RegleMetierError('Indiquer deux cbMarq (référence et obtenu) ou une opération.', 'E_PARAMETRES')
  }
}
