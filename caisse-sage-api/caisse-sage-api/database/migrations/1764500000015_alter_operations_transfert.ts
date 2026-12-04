import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Étape 5 — Ce que le connecteur retient de chaque opération écrite dans Sage.
 * sage_rg_no et transferee_le existent depuis l'étape 3.
 */
export default class extends BaseSchema {
  protected tableName = 'operations'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.integer('sage_cbmarq').nullable().unique()
      table.string('sage_piece', 13).nullable()
      /* Valeur écrite dans RG_Reference (CS<caisse>-<numéro>) : sert d'anti-doublon */
      table.string('sage_marqueur', 17).nullable().unique()
      table.integer('transfert_id').unsigned().nullable().references('id').inTable('transferts')
      table.text('transfert_erreur').nullable()
      table.integer('sage_ec_no').nullable()
      table.timestamp('comptabilisee_le').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('sage_cbmarq')
      table.dropColumn('sage_piece')
      table.dropColumn('sage_marqueur')
      table.dropColumn('transfert_id')
      table.dropColumn('transfert_erreur')
      table.dropColumn('sage_ec_no')
      table.dropColumn('comptabilisee_le')
    })
  }
}
