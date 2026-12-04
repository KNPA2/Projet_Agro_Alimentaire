import { BaseSchema } from '@adonisjs/lucid/schema'

/** Utilisateurs de l'application (caissiers, responsables, comptables, administrateurs) */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('login', 50).notNullable().unique()
      table.string('nom', 120).notNullable()
      table.string('password').notNullable()
      table
        .enu('role', ['caissier', 'responsable', 'comptable', 'admin'], {
          useNative: true,
          enumName: 'role_utilisateur',
          existingType: false,
        })
        .notNullable()
        .defaultTo('caissier')
      /* Caisse habituelle d'un caissier : il ne voit et ne saisit que sur elle */
      table.integer('caisse_id').unsigned().nullable().references('id').inTable('caisses').onDelete('SET NULL')
      /* Lien avec le caissier Sage (CO_No), utilisé au transfert (CO_NoCaissier) */
      table.integer('collaborateur_id').unsigned().nullable().references('id').inTable('collaborateurs').onDelete('SET NULL')
      table.boolean('actif').notNullable().defaultTo(true)
      table.timestamp('derniere_connexion').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS "role_utilisateur"')
  }
}
