import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import caisseConfig from '#config/caisse'
import Caisse from '#models/caisse'
import Collaborateur from '#models/collaborateur'
import Tiers from '#models/tiers'
import Compte from '#models/compte'
import Journal from '#models/journal'
import ModeReglement from '#models/mode_reglement'
import AuditService, { photo } from '#services/audit_service'
import { modeReglementValidator } from '#validators/caisse'
import { COUPURES } from '#domain/billetage'
import { LIBELLES_NATURE, NATURES, type Nature } from '#domain/types'

/** Référentiels copiés de Sage (lecture) et paramètres utiles au frontend */
export default class ReferentielsController {
  async caisses({ auth }: HttpContext) {
    const user = auth.getUserOrFail()
    const q = Caisse.query().orderBy('sage_ca_no')
    if (user.role === 'caissier') q.where('id', user.caisseId ?? 0)
    return q
  }

  async collaborateurs() {
    return Collaborateur.query().orderBy('nom')
  }

  /** GET /api/tiers?type=client&q=DBI&actifs=1 */
  async tiers({ request }: HttpContext) {
    const { type, q, actifs, page } = request.qs()
    const query = Tiers.query().orderBy('sage_ct_num')
    if (type === 'client' || type === 'fournisseur') query.where('type', type)
    if (actifs === '1') query.where('actif', true)
    if (q) query.where((w) => w.whereILike('sage_ct_num', `${q}%`).orWhereILike('intitule', `%${q}%`))
    return query.paginate(Number(page) || 1, 100)
  }

  /** GET /api/comptes?nature=sortie&q=60 : seulement les comptes autorisés pour la nature */
  async comptes({ request }: HttpContext) {
    const { nature, q, page, actifs } = request.qs()
    const query = Compte.query().orderBy('sage_cg_num')
    if (actifs === '1') query.where('actif', true)
    if ((NATURES as readonly string[]).includes(nature)) {
      const prefixes = caisseConfig.comptesAutorises[nature as Nature]
      query.where('actif', true).where((w) => {
        if (!prefixes.length) w.whereRaw('false')
        for (const p of prefixes) w.orWhereILike('sage_cg_num', `${p}%`)
      })
    }
    if (q) query.where((w) => w.whereILike('sage_cg_num', `${q}%`).orWhereILike('intitule', `%${q}%`))
    return query.paginate(Number(page) || 1, 100)
  }

  async journaux() {
    return Journal.query().orderBy('sage_jo_num')
  }

  async modes() {
    return ModeReglement.query().orderBy('sage_indice')
  }

  /** PATCH /api/modes-reglement/:id : dire si un mode compte dans le tiroir (admin) */
  async modifierMode({ auth, params, request }: HttpContext) {
    const { especes } = await request.validateUsing(modeReglementValidator)
    return db.transaction(async (trx) => {
      const mode = await ModeReglement.findOrFail(params.id, { client: trx })
      const avant = photo(mode)
      mode.especes = especes
      await mode.save()
      await AuditService.log({
        user: auth.user,
        action: 'mode_reglement_modifie',
        entite: 'mode_reglement',
        entiteId: mode.id,
        avant,
        apres: photo(mode),
        ip: request.ip(),
        trx,
      })
      return mode
    })
  }

  /** GET /api/parametres : natures, coupures FCFA, règles de saisie */
  async parametres() {
    return {
      natures: NATURES.map((n) => ({ code: n, libelle: LIBELLES_NATURE[n] })),
      coupures: COUPURES,
      comptesAutorises: caisseConfig.comptesAutorises,
      justificatifObligatoire: caisseConfig.justificatifObligatoire,
      plafondOperation: caisseConfig.plafondOperation,
      justificatif: caisseConfig.justificatif,
    }
  }
}
