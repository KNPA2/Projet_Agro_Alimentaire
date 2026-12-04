import { BaseSchema } from '@adonisjs/lucid/schema'

/** Étape 5 — Lots de transfert vers Sage (un lot = un clic « Transférer » ou une commande) */
export default class extends BaseSchema {
  protected tableName = 'transferts'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('lance_par').unsigned().nullable().references('id').inTable('users')
      table.enu('statut', ['en_cours', 'termine', 'erreurs', 'echec'], { useNative: true, enumName: 'statut_transfert', existingType: false }).notNullable()
      table.integer('caisse_id').unsigned().nullable().references('id').inTable('caisses')
      table.date('du').nullable()
      table.date('au').nullable()
      table.integer('nb_ecrites').notNullable().defaultTo(0)
      /* Lignes déjà présentes dans Sage (marqueur retrouvé) : rattachées sans nouvelle écriture */
      table.integer('nb_rattachees').notNullable().defaultTo(0)
      table.integer('nb_erreurs').notNullable().defaultTo(0)
      /* [{ operationId, numero, resultat, rgNo, piece, cbMarq, message }] */
      table.jsonb('detail').nullable()
      table.text('message').nullable()
      table.timestamp('debut').notNullable()
      table.timestamp('fin').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS "statut_transfert"')
  }
}
