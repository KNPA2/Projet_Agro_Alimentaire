import { BaseSchema } from '@adonisjs/lucid/schema'

/** Comptage des billets et pièces à la clôture */
export default class extends BaseSchema {
  protected tableName = 'comptages'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('journee_id').unsigned().notNullable().references('id').inTable('journees').onDelete('CASCADE')
      table.enu('type', ['billet', 'piece'], { useNative: true, enumName: 'type_coupure', existingType: false }).notNullable()
      table.integer('valeur').notNullable()
      table.integer('quantite').notNullable()
      table.unique(['journee_id', 'type', 'valeur'])
      table.check('?? >= 0', ['quantite'], 'comptages_quantite_positive')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS "type_coupure"')
  }
}
