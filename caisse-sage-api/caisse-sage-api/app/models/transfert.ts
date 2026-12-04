import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export interface DetailTransfert {
  operationId: number
  numero: number
  resultat: 'ecrite' | 'rattachee' | 'erreur'
  rgNo?: number
  piece?: string
  cbMarq?: number
  message?: string
}

const json = { prepare: (v: unknown) => (v == null ? null : JSON.stringify(v)) }

export default class Transfert extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare lancePar: number | null

  @column()
  declare statut: 'en_cours' | 'termine' | 'erreurs' | 'echec'

  @column()
  declare caisseId: number | null

  @column.date()
  declare du: DateTime | null

  @column.date()
  declare au: DateTime | null

  @column()
  declare nbEcrites: number

  @column()
  declare nbRattachees: number

  @column()
  declare nbErreurs: number

  @column(json)
  declare detail: DetailTransfert[] | null

  @column()
  declare message: string | null

  @column.dateTime()
  declare debut: DateTime

  @column.dateTime()
  declare fin: DateTime | null
}
