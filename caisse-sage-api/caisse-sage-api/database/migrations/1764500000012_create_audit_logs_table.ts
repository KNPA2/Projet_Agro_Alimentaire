import { BaseSchema } from '@adonisjs/lucid/schema'

/** Journal d'audit : qui a fait quoi, quand, avec l'état avant et après */
export default class extends BaseSchema {
  protected tableName = 'audit_logs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.bigIncrements('id')
      table.integer('user_id').unsigned().nullable().references('id').inTable('users')
      table.string('action', 60).notNullable()
      table.string('entite', 40).notNullable()
      table.integer('entite_id').nullable()
      table.jsonb('avant').nullable()
      table.jsonb('apres').nullable()
      table.string('ip', 45).nullable()
      table.timestamp('created_at').notNullable().defaultTo(this.now())
      table.index(['entite', 'entite_id'])
      table.index(['created_at'])
    })

    /* Le journal d'audit ne se modifie pas et ne s'efface pas */
    this.schema.raw(`
      CREATE OR REPLACE FUNCTION audit_logs_lecture_seule() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'Le journal d''audit ne peut pas être modifié';
      END;
      $$ LANGUAGE plpgsql;
    `)
    this.schema.raw(`
      CREATE TRIGGER audit_logs_pas_de_modification
      BEFORE UPDATE OR DELETE ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION audit_logs_lecture_seule();
    `)
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP FUNCTION IF EXISTS audit_logs_lecture_seule()')
  }
}
