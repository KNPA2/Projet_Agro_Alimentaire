import { BaseSchema } from '@adonisjs/lucid/schema'

/** Plan comptable (comptes de détail), copié depuis Sage (F_COMPTEG, CG_Type = 0) */
export default class extends BaseSchema {
  protected tableName = 'comptes'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('sage_cg_num', 13).notNullable().unique()
      table.string('intitule', 69).notNullable()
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
