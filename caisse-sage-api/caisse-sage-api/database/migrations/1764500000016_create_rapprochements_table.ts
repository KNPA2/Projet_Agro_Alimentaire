import { BaseSchema } from '@adonisjs/lucid/schema'

/** Étape 5 — Historique des rapprochements application / F_CREGLEMENT / F_ECRITUREC */
export default class extends BaseSchema {
  protected tableName = 'rapprochements'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('lance_par').unsigned().nullable().references('id').inTable('users')
      table.integer('caisse_id').unsigned().nullable().references('id').inTable('caisses')
      table.date('du').notNullable()
      table.date('au').notNullable()
      table.bigInteger('total_application').notNullable().defaultTo(0)
      table.bigInteger('total_sage').notNullable().defaultTo(0)
      table.bigInteger('total_comptabilite').notNullable().defaultTo(0)
      table.boolean('equilibre').notNullable()
      table.integer('nb_comptabilisees').notNullable().defaultTo(0)
      /* { compte: {etat: n}, lignes: [...] } */
      table.jsonb('detail').nullable()
      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
