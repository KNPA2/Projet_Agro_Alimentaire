import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column, hasOne } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasOne } from '@adonisjs/lucid/types/relations'
import type { Nature, StatutOperation } from '#domain/types'
import Journee from '#models/journee'
import Tiers from '#models/tiers'
import ModeReglement from '#models/mode_reglement'
import User from '#models/user'
import Caisse from '#models/caisse'
import Poste from '#models/poste'

export default class Operation extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare uuid: string

  @column()
  declare caisseId: number

  @column()
  declare journeeId: number

  @column()
  declare numero: number

  @column()
  declare nature: Nature

  @column.date()
  declare date: DateTime

  @column({ consume: (v: unknown) => Number(v) })
  declare montant: number

  @column()
  declare libelle: string

  @column()
  declare reference: string | null

  @column()
  declare banque: string | null

  @column()
  declare tiersId: number | null

  @column()
  declare compte: string | null

  @column()
  declare modeReglementId: number

  /** Chemin du fichier justificatif ; jamais renvoyé tel quel au client */
  @column({ serializeAs: null })
  declare justificatif: string | null

  @column()
  declare statut: StatutOperation

  @column()
  declare annuleId: number | null

  @column()
  declare motifAnnulation: string | null

  @column()
  declare saisiePar: number

  /** Poste de travail d'où l'opération a été saisie */
  @column()
  declare posteId: number | null

  @column()
  declare sageRgNo: number | null

  @column.dateTime()
  declare transfereeLe: DateTime | null

  /* Étape 5 — connecteur Sage */
  @column()
  declare sageCbmarq: number | null

  @column()
  declare sagePiece: string | null

  @column()
  declare sageMarqueur: string | null

  @column()
  declare transfertId: number | null

  @column()
  declare transfertErreur: string | null

  @column()
  declare sageEcNo: number | null

  @column.dateTime()
  declare comptabiliseeLe: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => Caisse)
  declare caisse: BelongsTo<typeof Caisse>

  @belongsTo(() => Journee)
  declare journee: BelongsTo<typeof Journee>

  @belongsTo(() => Tiers)
  declare tiers: BelongsTo<typeof Tiers>

  @belongsTo(() => ModeReglement)
  declare modeReglement: BelongsTo<typeof ModeReglement>

  @belongsTo(() => Poste)
  declare poste: BelongsTo<typeof Poste>

  @belongsTo(() => User, { foreignKey: 'saisiePar' })
  declare auteur: BelongsTo<typeof User>

  /** L'opération qui annule celle-ci, s'il y en a une */
  @hasOne(() => Operation, { foreignKey: 'annuleId' })
  declare annulation: HasOne<typeof Operation>

  /** Vrai si cette opération est elle-même une annulation */
  get estContrePassation() {
    return this.annuleId !== null
  }

  serializeExtras() {
    return { aUnJustificatif: Boolean(this.justificatif) }
  }
}
