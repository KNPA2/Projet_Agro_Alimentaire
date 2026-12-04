import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export interface CompteRenduReferentiel {
  lus: number
  crees: number
  modifies: number
  desactives: number
}

export default class SyncRun extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare lancePar: number | null

  @column()
  declare statut: 'en_cours' | 'reussi' | 'echec'

  @column({ prepare: (v: unknown) => (v == null ? null : JSON.stringify(v)) })
  declare detail: Record<string, CompteRenduReferentiel> | null

  @column()
  declare message: string | null

  @column.dateTime()
  declare debut: DateTime

  @column.dateTime()
  declare fin: DateTime | null
}
