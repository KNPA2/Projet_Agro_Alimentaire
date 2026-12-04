import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class ModeReglement extends BaseModel {
  static table = 'modes_reglement'

  @column({ isPrimary: true })
  declare id: number

  /** Valeur de F_CREGLEMENT.N_Reglement */
  @column()
  declare sageIndice: number

  @column()
  declare intitule: string

  @column()
  declare code: string | null

  /** Compte dans le tiroir de caisse (réglé par l'administrateur) */
  @column()
  declare especes: boolean

  @column()
  declare actif: boolean

  @column.dateTime()
  declare syncedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null
}
