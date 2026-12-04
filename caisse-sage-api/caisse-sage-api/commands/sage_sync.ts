import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * node ace sage:sync
 * Copie les référentiels (caisses, caissiers, tiers, comptes, journaux, modes
 * de règlement) depuis la copie de la base Sage. À planifier chaque matin.
 */
export default class SageSync extends BaseCommand {
  static commandName = 'sage:sync'
  static description = 'Synchronise les référentiels depuis la copie de la base Sage 100c'
  static options: CommandOptions = { startApp: true }

  async run() {
    const { default: SynchroService } = await import('#services/sage/synchro_service')
    const run = await SynchroService.lancer(null)
    if (run.statut === 'reussi') {
      this.logger.success('Synchronisation réussie')
      const table = this.ui.table()
      table.head(['Référentiel', 'Lus', 'Créés', 'Modifiés', 'Désactivés'])
      for (const [nom, c] of Object.entries(run.detail ?? {})) {
        table.row([nom, String(c.lus), String(c.crees), String(c.modifies), String(c.desactives)])
      }
      table.render()
    } else {
      this.logger.error(`Échec de la synchronisation : ${run.message}`)
      this.exitCode = 1
    }
  }
}
