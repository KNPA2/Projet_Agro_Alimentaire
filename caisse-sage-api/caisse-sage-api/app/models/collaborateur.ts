import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class Collaborateur extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare sageCoNo: number

  @column()
  declare nom: string

  @column()
  declare prenom: string | null

  @column()
  declare actif: boolean

  @column.dateTime()
  declare syncedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null
}
