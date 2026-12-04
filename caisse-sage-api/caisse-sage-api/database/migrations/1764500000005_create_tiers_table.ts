import { BaseSchema } from '@adonisjs/lucid/schema'

/** Clients et fournisseurs, copiés depuis Sage (F_COMPTET, CT_Type 0 et 1) */
export default class extends BaseSchema {
  protected tableName = 'tiers'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('sage_ct_num', 17).notNullable().unique()
      table.string('intitule', 69).notNullable()
      table.enu('type', ['client', 'fournisseur'], { useNative: true, enumName: 'type_tiers', existingType: false }).notNullable()
      /* Compte collectif du tiers (CG_NumPrinc), ex. 411000 */
      table.string('compte_collectif', 13).nullable()
      table.boolean('actif').notNullable().defaultTo(true)
      table.timestamp('synced_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
      table.index(['type', 'actif'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS "type_tiers"')
  }
}
