import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * node ace sage:transferer [--caisse=<id>] [--du=AAAA-MM-JJ] [--au=AAAA-MM-JJ] [--simulation]
 * Écrit dans la copie Sage les opérations des journées validées.
 */
export default class SageTransferer extends BaseCommand {
  static commandName = 'sage:transferer'
  static description = 'Transfère vers Sage (F_CREGLEMENT) les opérations des journées validées'
  static options: CommandOptions = { startApp: true }

  @flags.number({ description: "Identifiant de la caisse dans l'application" })
  declare caisse?: number

  @flags.string({ description: 'Date de début (AAAA-MM-JJ)' })
  declare du?: string

  @flags.string({ description: 'Date de fin (AAAA-MM-JJ)' })
  declare au?: string

  @flags.boolean({ description: "Affiche ce qui partirait, sans rien écrire" })
  declare simulation?: boolean

  async run() {
    const { default: TransfertService, versOperationATransferer, contexteCaisse } = await import('#services/sage/transfert_service')
    const { ligneCreglement } = await import('#domain/sage_creglement')
    const { default: sageConfig } = await import('#config/sage')
    const f = { caisseId: this.caisse, du: this.du, au: this.au }

    if (this.simulation) {
      const ops = await TransfertService.aTransferer(f)
      const table = this.ui.table()
      table.head(['N°', 'Date', 'Nature', 'Montant', 'RG_Type', 'RG_TypeReg', 'CG_Num', 'Problème'])
      for (const o of ops) {
        try {
          const l = ligneCreglement(versOperationATransferer(o), await contexteCaisse(o), { rgNo: 0, piece: '?' }, sageConfig.ligne)
          table.row([String(o.numero), o.date.toISODate()!, o.nature, String(l.RG_Montant), String(l.RG_Type), String(l.RG_TypeReg), String(l.CG_Num), ''])
        } catch (e: any) {
          table.row([String(o.numero), o.date.toISODate()!, o.nature, String(o.montant), '', '', '', e.message])
        }
      }
      table.render()
      this.logger.info(`${ops.length} opération(s) prête(s). Rien n'a été écrit.`)
      return
    }

    try {
      const lot = await TransfertService.lancer(null, f)
      this.logger.info(`Lot n°${lot.id} : ${lot.nbEcrites} écrite(s), ${lot.nbRattachees} rattachée(s), ${lot.nbErreurs} erreur(s)`)
      for (const d of lot.detail ?? []) {
        if (d.resultat === 'erreur') this.logger.error(`Opération ${d.numero} : ${d.message}`)
      }
      if (lot.statut === 'echec') {
        this.logger.error(lot.message ?? 'Échec')
        this.exitCode = 1
      } else if (lot.nbErreurs) this.exitCode = 2
    } catch (e: any) {
      this.logger.error(e.message)
      this.exitCode = 1
    }
  }
}
