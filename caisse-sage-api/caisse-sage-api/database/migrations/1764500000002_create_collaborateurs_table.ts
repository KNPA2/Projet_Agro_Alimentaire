import { BaseSchema } from '@adonisjs/lucid/schema'

/** Collaborateurs Sage marqués caissiers (F_COLLABORATEUR.CO_Caissier = 1) */
export default class extends BaseSchema {
  protected tableName = 'collaborateurs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('sage_co_no').notNullable().unique()
      table.string('nom', 69).notNullable()
      table.string('prenom', 69).nullable()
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
