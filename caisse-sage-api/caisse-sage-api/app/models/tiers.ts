import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class Tiers extends BaseModel {
  static table = 'tiers'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare sageCtNum: string

  @column()
  declare intitule: string

  @column()
  declare type: 'client' | 'fournisseur'

  @column()
  declare compteCollectif: string | null

  @column()
  declare actif: boolean

  @column.dateTime()
  declare syncedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null
}
