import { BaseSchema } from '@adonisjs/lucid/schema'

/** Journaux comptables, copiés depuis Sage (F_JOURNAUX) */
export default class extends BaseSchema {
  protected tableName = 'journaux'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('sage_jo_num', 6).notNullable().unique()
      table.string('intitule', 35).notNullable()
      /* JO_Type : 0 achats, 1 ventes, 2 trésorerie, 3 général, 4 situation */
      table.smallint('type').notNullable()
      table.string('compte_tresorerie', 13).nullable()
      table.boolean('actif').notNullable().defaultTo(true)
      table.timestamp('synced_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
