import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'
import type { EtatRapprochement, LigneRapprochement } from '#domain/rapprochement'

const nombre = { consume: (v: unknown) => Number(v) }

export default class Rapprochement extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare lancePar: number | null

  @column()
  declare caisseId: number | null

  @column.date()
  declare du: DateTime

  @column.date()
  declare au: DateTime

  @column(nombre)
  declare totalApplication: number

  @column(nombre)
  declare totalSage: number

  @column(nombre)
  declare totalComptabilite: number

  @column()
  declare equilibre: boolean

  @column()
  declare nbComptabilisees: number

  @column({ prepare: (v: unknown) => (v == null ? null : JSON.stringify(v)) })
  declare detail: { compte: Record<EtatRapprochement, number>; lignes: LigneRapprochement[] } | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
