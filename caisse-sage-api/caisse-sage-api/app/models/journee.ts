import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column, hasMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import type { StatutJournee } from '#domain/types'
import Caisse from '#models/caisse'
import User from '#models/user'
import Operation from '#models/operation'
import Comptage from '#models/comptage'

const nombre = { consume: (v: unknown) => (v === null || v === undefined ? null : Number(v)) }

export default class Journee extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare caisseId: number

  @column.date()
  declare date: DateTime

  @column()
  declare statut: StatutJournee

  @column(nombre)
  declare fondOuverture: number

  @column()
  declare ouvertePar: number

  @column.dateTime()
  declare ouverteLe: DateTime

  @column(nombre)
  declare theoriqueEspeces: number | null

  @column(nombre)
  declare compteEspeces: number | null

  @column(nombre)
  declare ecart: number | null

  @column()
  declare commentaireEcart: string | null

  @column()
  declare clotureePar: number | null

  @column.dateTime()
  declare clotureeLe: DateTime | null

  @column()
  declare valideePar: number | null

  @column.dateTime()
  declare valideeLe: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => Caisse)
  declare caisse: BelongsTo<typeof Caisse>

  @belongsTo(() => User, { foreignKey: 'ouvertePar' })
  declare ouvreur: BelongsTo<typeof User>

  @belongsTo(() => User, { foreignKey: 'clotureePar' })
  declare clotureur: BelongsTo<typeof User>

  @belongsTo(() => User, { foreignKey: 'valideePar' })
  declare validateur: BelongsTo<typeof User>

  @hasMany(() => Operation)
  declare operations: HasMany<typeof Operation>

  @hasMany(() => Comptage)
  declare comptages: HasMany<typeof Comptage>
}
