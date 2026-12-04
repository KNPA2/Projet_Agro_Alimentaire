import { BaseSchema } from '@adonisjs/lucid/schema'

/** Caisses, copiées depuis Sage (F_CAISSE) */
export default class extends BaseSchema {
  protected tableName = 'caisses'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('sage_ca_no').notNullable().unique()
      table.string('intitule', 69).notNullable()
      table.string('journal_code', 6).nullable()
      table.integer('sage_caissier_no').nullable()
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
