import { BaseSchema } from '@adonisjs/lucid/schema'

/** Historique des synchronisations des référentiels depuis Sage */
export default class extends BaseSchema {
  protected tableName = 'sync_runs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('lance_par').unsigned().nullable().references('id').inTable('users')
      table.enu('statut', ['en_cours', 'reussi', 'echec'], { useNative: true, enumName: 'statut_sync', existingType: false }).notNullable()
      /* Détail par référentiel : { tiers: { lus, crees, modifies, desactives }, ... } */
      table.jsonb('detail').nullable()
      table.text('message').nullable()
      table.timestamp('debut').notNullable()
      table.timestamp('fin').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS "statut_sync"')
  }
}
