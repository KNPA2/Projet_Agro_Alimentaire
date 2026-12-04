import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * node ace sage:test-numerotation --confirmer [--nombre=20] [--caisse=<CA_No>] [--compte=471000] [--nettoyer]
 * Écrit N lignes en parallèle dans la COPIE Sage et vérifie la numérotation.
 */
export default class SageTestNumerotation extends BaseCommand {
  static commandName = 'sage:test-numerotation'
  static description = 'Test de numérotation en concurrence sur la copie Sage (écrit des lignes de test)'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: 'Obligatoire : confirme que la base visée est une copie' })
  declare confirmer?: boolean

  @flags.number({ description: 'Nombre de lignes écrites en même temps', default: 20 })
  declare nombre: number

  @flags.number({ description: 'CA_No de la caisse Sage (par défaut la première caisse active)' })
  declare caisse?: number

  @flags.string({ description: 'Compte de contrepartie des lignes de test', default: '471000' })
  declare compte: string

  @flags.boolean({ description: 'Supprime les lignes de test à la fin' })
  declare nettoyer?: boolean

  async run() {
    if (!this.confirmer) {
      this.logger.error('Ce test écrit dans F_CREGLEMENT. Relancer avec --confirmer, sur la COPIE de la base uniquement.')
      this.exitCode = 1
      return
    }
    const { default: env } = await import('#start/env')
    const { default: Caisse } = await import('#models/caisse')
    const { default: Journal } = await import('#models/journal')
    const { default: ModeReglement } = await import('#models/mode_reglement')
    const { default: TestNumerotationService } = await import('#services/sage/test_numerotation_service')

    this.logger.info(`Base visée : ${env.get('SAGE_DB_HOST')} / ${env.get('SAGE_DB_DATABASE')}`)
    const caisse = this.caisse
      ? await Caisse.findByOrFail('sage_ca_no', this.caisse)
      : await Caisse.query().where('actif', true).orderBy('sage_ca_no').firstOrFail()
    const journal = caisse.journalCode ? await Journal.findBy('sage_jo_num', caisse.journalCode) : null
    const especes = await ModeReglement.query().where('especes', true).where('actif', true).firstOrFail()

    const r = await TestNumerotationService.lancer({
      nombre: this.nombre,
      caisse: {
        caNo: caisse.sageCaNo,
        journal: caisse.journalCode ?? '',
        compteTresorerie: journal?.compteTresorerie ?? null,
        caissierNo: caisse.sageCaissierNo ?? 0,
      },
      compte: this.compte,
      modeSageIndice: especes.sageIndice,
      nettoyer: Boolean(this.nettoyer),
    })

    this.logger.info(`Essai TN${r.essai} : ${r.lignes.length}/${this.nombre} ligne(s) en ${r.dureeMs} ms`)
    if (r.lignes.length) {
      this.logger.info(`RG_No ${r.lignes[0].rgNo} → ${r.lignes.at(-1)!.rgNo} ; pièces ${r.lignes[0].piece} → ${r.lignes.at(-1)!.piece}`)
    }
    for (const e of r.erreurs) this.logger.error(e)
    if (r.doublonsRgNo.length) this.logger.error(`RG_No en double : ${r.doublonsRgNo.join(', ')}`)
    if (r.doublonsPiece.length) this.logger.error(`Pièces en double : ${r.doublonsPiece.join(', ')}`)
    if (r.trousRgNo.length) this.logger.error(`Trous dans RG_No : ${r.trousRgNo.join(', ')}`)
    if (r.trousPiece.length) this.logger.error(`Trous dans les pièces : ${r.trousPiece.join(', ')}`)
    if (r.nettoyees) this.logger.info(`${r.nettoyees} ligne(s) de test supprimée(s)`)
    if (r.ok) this.logger.success('Numérotation correcte : aucun doublon, aucun trou')
    else this.exitCode = 2
  }
}
