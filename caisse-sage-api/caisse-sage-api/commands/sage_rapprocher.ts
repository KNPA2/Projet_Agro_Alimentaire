import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * node ace sage:rapprocher --du=AAAA-MM-JJ --au=AAAA-MM-JJ [--caisse=<id>]
 * Rapproche application / F_CREGLEMENT / F_ECRITUREC et passe en « comptabilisée »
 * les opérations dont l'écriture est retrouvée.
 */
export default class SageRapprocher extends BaseCommand {
  static commandName = 'sage:rapprocher'
  static description = 'Rapproche les opérations transférées avec Sage (gestion et comptabilité)'
  static options: CommandOptions = { startApp: true }

  @flags.string({ description: 'Date de début (AAAA-MM-JJ)', required: true })
  declare du: string

  @flags.string({ description: 'Date de fin (AAAA-MM-JJ)', required: true })
  declare au: string

  @flags.number({ description: "Identifiant de la caisse dans l'application" })
  declare caisse?: number

  async run() {
    const { default: RapprochementService } = await import('#services/sage/rapprochement_service')
    const r = await RapprochementService.lancer(null, { du: this.du, au: this.au, caisseId: this.caisse })
    const t = this.ui.table()
    t.head(['', 'Application', 'Sage (F_CREGLEMENT)', 'Comptabilité (F_ECRITUREC)'])
    t.row(['Total', String(r.totalApplication), String(r.totalSage), String(r.totalComptabilite)])
    t.render()
    for (const [etat, n] of Object.entries(r.detail?.compte ?? {})) if (n) this.logger.info(`${etat} : ${n}`)
    this.logger.info(`${r.nbComptabilisees} opération(s) passée(s) en « comptabilisée »`)
    if (r.equilibre) this.logger.success('Rapprochement équilibré')
    else {
      this.logger.error('Écarts à examiner (voir l’écran Rapprochement)')
      this.exitCode = 2
    }
  }
}
