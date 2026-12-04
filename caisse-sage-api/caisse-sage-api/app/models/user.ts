import { DateTime } from 'luxon'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import type { Role } from '#domain/types'
import Caisse from '#models/caisse'
import Collaborateur from '#models/collaborateur'

const AuthFinder = withAuthFinder(() => hash.use('scrypt'), {
  uids: ['login'],
  passwordColumnName: 'password',
})

export default class User extends compose(BaseModel, AuthFinder) {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare login: string

  @column()
  declare nom: string

  @column({ serializeAs: null })
  declare password: string

  @column()
  declare role: Role

  @column()
  declare caisseId: number | null

  @column()
  declare collaborateurId: number | null

  @column()
  declare actif: boolean

  @column.dateTime()
  declare derniereConnexion: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => Caisse)
  declare caisse: BelongsTo<typeof Caisse>

  @belongsTo(() => Collaborateur)
  declare collaborateur: BelongsTo<typeof Collaborateur>

  static accessTokens = DbAccessTokensProvider.forModel(User, {
    expiresIn: '12 hours',
    prefix: 'cai_',
  })

  /** Un caissier ne travaille que sur sa caisse ; les autres rôles sur toutes */
  peutUtiliserCaisse(caisseId: number) {
    return this.role !== 'caissier' || this.caisseId === caisseId
  }
}
