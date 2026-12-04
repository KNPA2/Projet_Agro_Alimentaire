import { HttpContext } from '@adonisjs/core/http'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { LucidRow } from '@adonisjs/lucid/types/model'
import AuditLog from '#models/audit_log'
import type User from '#models/user'

/** Colonnes jamais copiées dans le journal d'audit */
const CHAMPS_MASQUES = new Set(['password'])

/** Photo des colonnes d'un enregistrement, pour l'audit (sans les secrets) */
export function photo(row: LucidRow | null | undefined): Record<string, unknown> | null {
  if (!row) return null
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row.$attributes)) {
    if (CHAMPS_MASQUES.has(k)) continue
    out[k] = v && typeof v === 'object' && 'toISO' in v ? (v as any).toISO() : v
  }
  return out
}

export interface EntreeAudit {
  user?: User | null
  action: string
  entite: string
  entiteId?: number | null
  avant?: Record<string, unknown> | null
  apres?: Record<string, unknown> | null
  ip?: string | null
  trx?: TransactionClientContract
}

export default class AuditService {
  /**
   * Écrit une ligne d'audit. Appelée dans la même transaction que l'action :
   * si l'action échoue, la ligne d'audit est annulée avec elle.
   */
  static async log(e: EntreeAudit) {
    /* Le poste et l'adresse IP viennent de la requête en cours (absents pour une commande ace) */
    const ctx = HttpContext.get()
    await AuditLog.create(
      {
        userId: e.user?.id ?? null,
        action: e.action,
        entite: e.entite,
        entiteId: e.entiteId ?? null,
        avant: e.avant ?? null,
        apres: e.apres ?? null,
        ip: e.ip ?? ctx?.request.ip() ?? null,
        posteId: ctx?.poste?.id ?? null,
      },
      { client: e.trx }
    )
  }
}
