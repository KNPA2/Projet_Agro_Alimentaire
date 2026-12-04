import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class Compte extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare sageCgNum: string

  @column()
  declare intitule: string

  @column()
  declare actif: boolean

  @column.dateTime()
  declare syncedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null
}
