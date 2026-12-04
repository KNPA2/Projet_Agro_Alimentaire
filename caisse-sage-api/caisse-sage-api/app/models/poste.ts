import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'

export default class Poste extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare identifiant: string

  @column()
  declare nom: string | null

  @column()
  declare nomMachine: string | null

  @column()
  declare derniereIp: string | null

  @column()
  declare navigateur: string | null

  @column()
  declare autorise: boolean

  @column()
  declare dernierUserId: number | null

  @column.dateTime()
  declare premiereVue: DateTime

  @column.dateTime()
  declare derniereVue: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => User, { foreignKey: 'dernierUserId' })
  declare dernierUtilisateur: BelongsTo<typeof User>

  /** Ce qu'on affiche partout : le nom donné, sinon le nom de la machine, sinon un code court */
  get libelle(): string {
    return this.nom ?? this.nomMachine ?? `Poste ${this.identifiant.slice(0, 8).toUpperCase()}`
  }

  serializeExtras() {
    return { libelle: this.libelle }
  }
}
