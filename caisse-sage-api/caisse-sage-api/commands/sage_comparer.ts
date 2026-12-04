import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Tests de comparaison (copie Sage) :
 *   node ace sage:comparer --reference=<cbMarq saisi dans Sage> --obtenu=<cbMarq écrit par l'application>
 *   node ace sage:comparer --operation=<id de l'opération>
 */
export default class SageComparer extends BaseCommand {
  static commandName = 'sage:comparer'
  static description = 'Compare deux lignes F_CREGLEMENT, ou une opération transférée à sa ligne Sage'
  static options: CommandOptions = { startApp: true }

  @flags.number({ description: 'cbMarq de la ligne saisie dans Sage' })
  declare reference?: number

  @flags.number({ description: "cbMarq de la ligne écrite par l'application" })
  declare obtenu?: number

  @flags.number({ description: "Identifiant d'une opération transférée" })
  declare operation?: number

  async run() {
    const { default: ComparaisonService } = await import('#services/sage/comparaison_service')
    let r
    if (this.operation) r = await ComparaisonService.operation(this.operation)
    else if (this.reference && this.obtenu) r = await ComparaisonService.deuxLignes(this.reference, this.obtenu)
    else {
      this.logger.error('Indiquer --reference et --obtenu, ou --operation')
      this.exitCode = 1
      return
    }

    const t = this.ui.table()
    t.head(['Colonne', 'Référence', 'Obtenu', 'Attendue ?', 'Raison'])
    for (const d of r.differences) {
      t.row([d.colonne, String(d.reference), String(d.obtenu), d.attendue ? 'oui' : 'NON', d.raison ?? ''])
    }
    t.render()
    this.logger.info(`${r.colonnes} colonnes comparées, ${r.differences.length} différence(s)`)
    if (r.identique) this.logger.success('Identiques, hors différences attendues')
    else {
      this.logger.error('Différences NON attendues : à corriger dans le connecteur ou à justifier')
      this.exitCode = 2
    }
  }
}
