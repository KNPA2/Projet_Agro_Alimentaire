import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import caisseConfig from '#config/caisse'
import Operation from '#models/operation'
import OperationService from '#services/operation_service'
import { verifierAccesCaisse } from '#services/journee_service'
import { annulationValidator, listeOperationsValidator, operationValidator } from '#validators/caisse'
import { RegleMetierError } from '#domain/types'

export default class OperationsController {
  /** GET /api/operations : liste filtrée (journée, caisse, nature, statut, dates, recherche) */
  async index({ auth, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const f = await request.validateUsing(listeOperationsValidator, { data: request.qs() })

    const q = Operation.query()
      .preload('tiers')
      .preload('modeReglement')
      .preload('auteur')
      .preload('annulation')
      .orderBy('numero', 'desc')

    if (user.role === 'caissier') q.where('caisse_id', user.caisseId ?? 0)
    else if (f.caisseId) q.where('caisse_id', f.caisseId)
    if (f.journeeId) q.where('journee_id', f.journeeId)
    if (f.nature) q.where('nature', f.nature)
    if (f.natures) q.whereIn('nature', f.natures.split(','))
    if (f.statut) q.where('statut', f.statut)
    if (f.du) q.where('date', '>=', DateTime.fromJSDate(f.du).toISODate()!)
    if (f.au) q.where('date', '<=', DateTime.fromJSDate(f.au).toISODate()!)
    if (f.recherche) {
      const r = `%${f.recherche}%`
      q.where((w) => {
        w.whereILike('libelle', r)
          .orWhereILike('reference', r)
          .orWhereHas('tiers', (t) => t.whereILike('intitule', r).orWhereILike('sage_ct_num', r))
      })
    }
    return q.paginate(f.page ?? 1, 100)
  }

  async show({ auth, params }: HttpContext) {
    const op = await Operation.query()
      .where('id', params.id)
      .preload('tiers')
      .preload('modeReglement')
      .preload('auteur')
      .preload('annulation')
      .firstOrFail()
    verifierAccesCaisse(auth.getUserOrFail(), op.caisseId)
    return op
  }

  /** POST /api/operations (multipart si justificatif) */
  async store({ auth, request, response }: HttpContext) {
    const { caisseId, ...d } = await request.validateUsing(operationValidator)
    const op = await OperationService.creer(auth.getUserOrFail(), caisseId, d, this.fichier(request), request.ip())
    return response.created(op)
  }

  /** PUT /api/operations/:id */
  async update({ auth, params, request }: HttpContext) {
    const { caisseId: _ignore, ...d } = await request.validateUsing(operationValidator)
    return OperationService.modifier(auth.getUserOrFail(), Number(params.id), d, this.fichier(request), request.ip())
  }

  /** POST /api/operations/:id/annulation */
  async annuler({ auth, params, request, response }: HttpContext) {
    const { motif } = await request.validateUsing(annulationValidator)
    const inverse = await OperationService.annuler(auth.getUserOrFail(), Number(params.id), motif, request.ip())
    return response.created(inverse)
  }

  /** GET /api/operations/:id/justificatif */
  async justificatif({ auth, params, response }: HttpContext) {
    const op = await Operation.findOrFail(params.id)
    verifierAccesCaisse(auth.getUserOrFail(), op.caisseId)
    if (!op.justificatif) return response.notFound({ errors: [{ message: "Pas de justificatif pour cette opération." }] })
    return response.download(OperationService.cheminJustificatif(op.justificatif))
  }

  private fichier(request: HttpContext['request']) {
    const f = request.file('justificatif', {
      size: caisseConfig.justificatif.taille,
      extnames: caisseConfig.justificatif.extensions,
    })
    if (!f) return null
    if (!f.isValid) {
      throw new RegleMetierError(
        `Justificatif refusé : ${f.errors.map((e) => e.message).join(', ')}`,
        'E_JUSTIFICATIF',
        'justificatif'
      )
    }
    return f
  }
}
