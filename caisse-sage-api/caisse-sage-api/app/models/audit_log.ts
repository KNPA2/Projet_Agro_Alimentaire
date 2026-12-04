import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import Poste from '#models/poste'

export default class AuditLog extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare userId: number | null

  @column()
  declare action: string

  @column()
  declare entite: string

  @column()
  declare entiteId: number | null

  @column({ prepare: (v: unknown) => (v == null ? null : JSON.stringify(v)) })
  declare avant: Record<string, unknown> | null

  @column({ prepare: (v: unknown) => (v == null ? null : JSON.stringify(v)) })
  declare apres: Record<string, unknown> | null

  @column()
  declare ip: string | null

  @column()
  declare posteId: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @belongsTo(() => Poste)
  declare poste: BelongsTo<typeof Poste>
}
