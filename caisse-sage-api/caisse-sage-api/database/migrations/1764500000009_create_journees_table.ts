import { BaseSchema } from '@adonisjs/lucid/schema'

/** Journées de caisse : ouverture, clôture avec comptage, validation */
export default class extends BaseSchema {
  protected tableName = 'journees'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('caisse_id').unsigned().notNullable().references('id').inTable('caisses')
      table.date('date').notNullable()
      table
        .enu('statut', ['ouverte', 'cloturee', 'validee'], {
          useNative: true,
          enumName: 'statut_journee',
          existingType: false,
        })
        .notNullable()
        .defaultTo('ouverte')

      /* Ouverture : le fond est repris du comptage de la dernière clôture */
      table.bigInteger('fond_ouverture').notNullable().defaultTo(0)
      table.integer('ouverte_par').unsigned().notNullable().references('id').inTable('users')
      table.timestamp('ouverte_le').notNullable()

      /* Clôture */
      table.bigInteger('theorique_especes').nullable()
      table.bigInteger('compte_especes').nullable()
      table.bigInteger('ecart').nullable()
      table.text('commentaire_ecart').nullable()
      table.integer('cloturee_par').unsigned().nullable().references('id').inTable('users')
      table.timestamp('cloturee_le').nullable()

      /* Validation par le responsable : verrouille la journée */
      table.integer('validee_par').unsigned().nullable().references('id').inTable('users')
      table.timestamp('validee_le').nullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      table.unique(['caisse_id', 'date'])
    })

    /* Une seule journée ouverte à la fois par caisse */
    this.schema.raw(
      `CREATE UNIQUE INDEX journees_une_ouverte_par_caisse ON journees (caisse_id) WHERE statut = 'ouverte'`
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS "statut_journee"')
  }
}
