import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Opérations de caisse : règlements clients et fournisseurs, entrées, sorties.
 * Une opération n'est jamais effacée : on l'annule par une opération inverse
 * (contre-passation) datée du jour.
 */
export default class extends BaseSchema {
  protected tableName = 'operations'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      /* Identifiant unique, réutilisé au transfert vers Sage pour éviter tout doublon */
      table.uuid('uuid').notNullable().unique().defaultTo(this.raw('gen_random_uuid()'))
      table.integer('caisse_id').unsigned().notNullable().references('id').inTable('caisses')
      table.integer('journee_id').unsigned().notNullable().references('id').inTable('journees')
      /* N° de pièce interne, continu par caisse */
      table.integer('numero').notNullable()
      table
        .enu('nature', ['reglement_client', 'reglement_fournisseur', 'entree', 'sortie'], {
          useNative: true,
          enumName: 'nature_operation',
          existingType: false,
        })
        .notNullable()
      table.date('date').notNullable()
      table.bigInteger('montant').notNullable()
      table.string('libelle', 69).notNullable()
      table.string('reference', 17).nullable()
      table.string('banque', 35).nullable()
      table.integer('tiers_id').unsigned().nullable().references('id').inTable('tiers')
      table.string('compte', 13).nullable()
      table.integer('mode_reglement_id').unsigned().notNullable().references('id').inTable('modes_reglement')
      table.string('justificatif', 255).nullable()
      table
        .enu('statut', ['brouillon', 'validee', 'transferee', 'comptabilisee'], {
          useNative: true,
          enumName: 'statut_operation',
          existingType: false,
        })
        .notNullable()
        .defaultTo('brouillon')
      /* Annulation : cette opération annule l'opération `annule_id` */
      table.integer('annule_id').unsigned().nullable().unique().references('id').inTable('operations')
      table.text('motif_annulation').nullable()
      table.integer('saisie_par').unsigned().notNullable().references('id').inTable('users')

      /* Rempli par le connecteur à l'étape 4 */
      table.integer('sage_rg_no').nullable()
      table.timestamp('transferee_le').nullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      table.unique(['caisse_id', 'numero'])
      table.index(['journee_id'])
      table.index(['statut'])
      table.check('?? > 0', ['montant'], 'operations_montant_positif')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS "nature_operation"')
    this.schema.raw('DROP TYPE IF EXISTS "statut_operation"')
  }
}
