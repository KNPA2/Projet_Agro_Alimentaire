import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import AuditLog from '#models/audit_log'
import { listeAuditValidator } from '#validators/caisse'

export default class AuditController {
  /** GET /api/audit : journal d'audit (responsable, comptable, admin) */
  async index({ request }: HttpContext) {
    const f = await request.validateUsing(listeAuditValidator, { data: request.qs() })
    const q = AuditLog.query().preload('user').preload('poste').orderBy('id', 'desc')
    if (f.entite) q.where('entite', f.entite)
    if (f.entiteId) q.where('entite_id', f.entiteId)
    if (f.userId) q.where('user_id', f.userId)
    if (f.posteId) q.where('poste_id', f.posteId)
    if (f.action) q.where('action', f.action)
    if (f.du) q.where('created_at', '>=', DateTime.fromJSDate(f.du).startOf('day').toSQL()!)
    if (f.au) q.where('created_at', '<=', DateTime.fromJSDate(f.au).endOf('day').toSQL()!)
    return q.paginate(f.page ?? 1, 100)
  }
}
