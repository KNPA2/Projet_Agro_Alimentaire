import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import Poste from '#models/poste'
import AuditService, { photo } from '#services/audit_service'
import PosteService from '#services/poste_service'
import { posteValidator } from '#validators/caisse'
import caisseConfig from '#config/caisse'

export default class PostesController {
  /** GET /api/postes : postes de travail, avec le nombre d'actions et d'opérations de chacun */
  async index() {
    const postes = await Poste.query().preload('dernierUtilisateur').orderBy('derniere_vue', 'desc')
    const actions = await db.from('audit_logs').select('poste_id').count('* as n').whereNotNull('poste_id').groupBy('poste_id')
    const operations = await db.from('operations').select('poste_id').count('* as n').whereNotNull('poste_id').groupBy('poste_id')
    const nb = (rows: any[], id: number) => Number(rows.find((r) => r.poste_id === id)?.n ?? 0)
    return {
      approbationObligatoire: caisseConfig.postes.approbationObligatoire,
      postes: postes.map((p) => ({ ...p.serialize(), nbActions: nb(actions, p.id), nbOperations: nb(operations, p.id) })),
    }
  }

  /** PATCH /api/postes/:id : nommer, autoriser ou bloquer un poste (administrateur) */
  async update({ auth, params, request }: HttpContext) {
    const d = await request.validateUsing(posteValidator)
    return db.transaction(async (trx) => {
      const poste = await Poste.query({ client: trx }).where('id', params.id).forUpdate().firstOrFail()
      const avant = photo(poste)
      if (d.nom !== undefined) poste.nom = d.nom?.trim() || null
      if (d.autorise !== undefined) poste.autorise = d.autorise
      await poste.useTransaction(trx).save()
      await AuditService.log({
        user: auth.getUserOrFail(),
        action: d.autorise === false ? 'poste_bloque' : d.autorise === true ? 'poste_autorise' : 'poste_renomme',
        entite: 'poste',
        entiteId: poste.id,
        avant,
        apres: photo(poste),
        trx,
      })
      PosteService.oublier(poste.identifiant)
      return poste
    })
  }
}
