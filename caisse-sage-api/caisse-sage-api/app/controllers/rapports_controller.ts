import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import RapportService, { type FiltreRapport } from '#services/rapport_service'
import { rapportValidator } from '#validators/caisse'
import { RegleMetierError } from '#domain/types'
import type { DocumentTabulaire } from '#domain/rapports'

export default class RapportsController {
  private async filtre({ auth, request }: HttpContext) {
    const v = await request.validateUsing(rapportValidator, { data: request.qs() })
    const du = DateTime.fromJSDate(v.du)
    const au = DateTime.fromJSDate(v.au)
    if (au.diff(du, 'days').days > 366) {
      throw new RegleMetierError('La période ne peut pas dépasser un an.', 'E_PERIODE', 'au')
    }
    const f: FiltreRapport = { caisseId: v.caisseId, du: du.toISODate()!, au: au.toISODate()! }
    return { f: RapportService.filtreDroits(auth.getUserOrFail(), f), format: v.format ?? 'json', axe: v.axe ?? 'nature' }
  }

  private async envoyer(ctx: HttpContext, doc: DocumentTabulaire, format: 'pdf' | 'xlsx', nom: string) {
    const fichier = await RapportService.exporter(doc, format, nom)
    ctx.response.header('Content-Type', fichier.type)
    ctx.response.header('Content-Disposition', `attachment; filename="${fichier.nom}"`)
    return ctx.response.send(fichier.contenu)
  }

  /** GET /api/rapports/journal?du&au[&caisseId][&format=pdf|xlsx] */
  async journal(ctx: HttpContext) {
    const { f, format } = await this.filtre(ctx)
    const { journal, document } = await RapportService.journal(f)
    if (format === 'json') return journal
    return this.envoyer(ctx, document, format, `journal-caisse_${f.du}_${f.au}`)
  }

  /** GET /api/rapports/recapitulatif?du&au&axe=nature|mode|jour|caissier|compte[&format] */
  async recapitulatif(ctx: HttpContext) {
    const { f, format, axe } = await this.filtre(ctx)
    const { recap, document } = await RapportService.recap(f, axe)
    if (format === 'json') return recap
    return this.envoyer(ctx, document, format, `recapitulatif-${axe}_${f.du}_${f.au}`)
  }
}
