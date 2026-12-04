import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Modes de règlement, copiés depuis Sage (P_REGLEMENT).
 * `sage_indice` est la valeur écrite dans F_CREGLEMENT.N_Reglement.
 * `especes` se règle dans l'écran d'administration : c'est lui qui dit
 * si le mode compte dans le tiroir de caisse.
 */
export default class extends BaseSchema {
  protected tableName = 'modes_reglement'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.smallint('sage_indice').notNullable().unique()
      table.string('intitule', 35).notNullable()
      table.string('code', 17).nullable()
      table.boolean('especes').notNullable().defaultTo(false)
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
