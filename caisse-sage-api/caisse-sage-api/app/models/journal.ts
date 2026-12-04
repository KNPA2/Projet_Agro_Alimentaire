import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class Journal extends BaseModel {
  static table = 'journaux'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare sageJoNum: string

  @column()
  declare intitule: string

  @column()
  declare type: number

  @column()
  declare compteTresorerie: string | null

  @column()
  declare actif: boolean

  @column.dateTime()
  declare syncedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null
}
