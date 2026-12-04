import { BaseModel, column } from '@adonisjs/lucid/orm'
import type { TypeCoupure } from '#domain/billetage'

export default class Comptage extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare journeeId: number

  @column()
  declare type: TypeCoupure

  @column()
  declare valeur: number

  @column()
  declare quantite: number
}
