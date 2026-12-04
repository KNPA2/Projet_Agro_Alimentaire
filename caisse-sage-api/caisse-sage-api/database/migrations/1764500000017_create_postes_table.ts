import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Postes de travail : chaque navigateur qui utilise l'application reçoit un
 * identifiant permanent (envoyé dans l'en-tête X-Poste). L'administrateur lui
 * donne un nom (« Caisse boutique 1 ») et peut le bloquer.
 * Chaque ligne d'audit et chaque opération retiennent le poste d'où elles viennent.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('postes', (table) => {
      table.increments('id')
      table.uuid('identifiant').notNullable().unique()
      /* Nom donné par l'administrateur */
      table.string('nom', 60).nullable()
      /* Nom de l'ordinateur retrouvé par le DNS du réseau à partir de l'adresse IP */
      table.string('nom_machine', 255).nullable()
      table.string('derniere_ip', 45).nullable()
      table.string('navigateur', 255).nullable()
      table.boolean('autorise').notNullable().defaultTo(true)
      table.integer('dernier_user_id').unsigned().nullable().references('id').inTable('users')
      table.timestamp('premiere_vue').notNullable()
      table.timestamp('derniere_vue').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })

    /* Le trigger du journal d'audit interdit UPDATE et DELETE, pas l'ajout d'une colonne */
    this.schema.alterTable('audit_logs', (table) => {
      table.integer('poste_id').unsigned().nullable().references('id').inTable('postes')
      table.index(['poste_id'])
    })
    this.schema.alterTable('operations', (table) => {
      table.integer('poste_id').unsigned().nullable().references('id').inTable('postes')
    })
  }

  async down() {
    this.schema.alterTable('operations', (table) => table.dropColumn('poste_id'))
    this.schema.alterTable('audit_logs', (table) => table.dropColumn('poste_id'))
    this.schema.dropTable('postes')
  }
}
