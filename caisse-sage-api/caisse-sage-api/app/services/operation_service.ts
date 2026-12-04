/*
| Saisie des opérations : règlements clients et fournisseurs, entrées, sorties.
| Une opération ne s'efface jamais : elle se modifie tant qu'elle est en brouillon
| dans une journée ouverte, puis s'annule par une opération inverse datée du jour.
*/
import { HttpContext } from '@adonisjs/core/http'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import env from '#start/env'
import caisseConfig from '#config/caisse'
import Operation from '#models/operation'
import Journee from '#models/journee'
import Tiers from '#models/tiers'
import Compte from '#models/compte'
import ModeReglement from '#models/mode_reglement'
import type User from '#models/user'
import AuditService, { photo } from '#services/audit_service'
import JourneeService, { aujourdhui, verifierAccesCaisse } from '#services/journee_service'
import { RegleMetierError, type Nature } from '#domain/types'
import { verifierAction, verifierAnnulable, verifierModifiable, verifierSaisie } from '#domain/regles'

export interface DonneesOperation {
  nature: Nature
  montant: number
  libelle: string
  reference?: string | null
  banque?: string | null
  tiersId?: number | null
  compte?: string | null
  modeReglementId: number
}

const dossierJustificatifs = () => app.makePath(env.get('JUSTIFICATIFS_DIR') ?? 'storage/justificatifs')

export default class OperationService {
  /** Contrôle complet d'une saisie, avec les référentiels lus en base */
  private static async controler(
    d: DonneesOperation,
    aUnJustificatif: boolean,
    trx: TransactionClientContract
  ) {
    const [tiers, compte, mode] = await Promise.all([
      d.tiersId ? Tiers.find(d.tiersId, { client: trx }) : null,
      d.compte ? Compte.findBy('sage_cg_num', d.compte, { client: trx }) : null,
      ModeReglement.find(d.modeReglementId, { client: trx }),
    ])
    if (d.tiersId && !tiers) throw new RegleMetierError('Tiers introuvable.', 'E_TIERS', 'tiersId')
    if (d.compte && !compte) throw new RegleMetierError(`Compte ${d.compte} introuvable.`, 'E_COMPTE', 'compte')

    verifierSaisie(
      {
        nature: d.nature,
        montant: d.montant,
        libelle: d.libelle,
        reference: d.reference,
        tiers: tiers ? { type: tiers.type, actif: tiers.actif, compteCollectif: tiers.compteCollectif } : null,
        compte: compte ? { numero: compte.sageCgNum, actif: compte.actif } : null,
        mode: mode ? { especes: mode.especes, actif: mode.actif } : null,
        aUnJustificatif,
      },
      caisseConfig
    )
  }

  /** Range le justificatif sous storage/justificatifs/AAAA/MM/<uuid>.<ext> et renvoie le chemin relatif */
  private static async rangerJustificatif(fichier: MultipartFile, uuid: string) {
    const sousDossier = DateTime.now().toFormat('yyyy/LL')
    const dossier = `${dossierJustificatifs()}/${sousDossier}`
    await mkdir(dossier, { recursive: true })
    const nom = `${uuid}.${fichier.extname ?? 'bin'}`
    await fichier.move(dossier, { name: nom, overwrite: false })
    return `${sousDossier}/${nom}`
  }

  static cheminJustificatif(relatif: string) {
    return `${dossierJustificatifs()}/${relatif}`
  }

  static async creer(
    user: User,
    caisseId: number,
    d: DonneesOperation,
    fichier: MultipartFile | null,
    ip?: string
  ) {
    verifierAccesCaisse(user, caisseId)

    return db.transaction(async (trx) => {
      const journee = await JourneeService.courante(caisseId, trx)
      if (!journee) throw new RegleMetierError("Aucune journée n'est ouverte sur cette caisse.", 'E_PAS_OUVERTE')
      /* Verrou de la journée : une clôture ne peut pas passer pendant cette saisie */
      await Journee.query({ client: trx }).where('id', journee.id).forUpdate().firstOrFail()
      verifierAction('saisir', journee.statut, user.role)

      await OperationService.controler(d, Boolean(fichier), trx)

      const uuid = randomUUID()
      const numero = await OperationService.numeroSuivant(caisseId, trx)
      const justificatif = fichier ? await OperationService.rangerJustificatif(fichier, uuid) : null

      const op = await Operation.create(
        {
          uuid,
          caisseId,
          journeeId: journee.id,
          numero,
          nature: d.nature,
          date: aujourdhui(),
          montant: d.montant,
          libelle: d.libelle.trim(),
          reference: d.reference?.trim() || null,
          banque: d.banque?.trim() || null,
          tiersId: d.tiersId ?? null,
          compte: d.compte ?? null,
          modeReglementId: d.modeReglementId,
          justificatif,
          statut: 'brouillon',
          saisiePar: user.id,
          posteId: HttpContext.get()?.poste?.id ?? null,
        },
        { client: trx }
      )
      await AuditService.log({
        user,
        action: 'operation_creee',
        entite: 'operation',
        entiteId: op.id,
        apres: photo(op),
        ip,
        trx,
      })
      return op
    })
  }

  static async modifier(
    user: User,
    operationId: number,
    d: DonneesOperation,
    fichier: MultipartFile | null,
    ip?: string
  ) {
    return db.transaction(async (trx) => {
      const op = await Operation.query({ client: trx }).where('id', operationId).forUpdate().firstOrFail()
      verifierAccesCaisse(user, op.caisseId)
      const journee = await Journee.query({ client: trx }).where('id', op.journeeId).forUpdate().firstOrFail()
      verifierAction('modifier_operation', journee.statut, user.role)
      const dejaAnnulee = Boolean(await Operation.query({ client: trx }).where('annule_id', op.id).first())
      verifierModifiable(op.statut, op.estContrePassation, dejaAnnulee)

      if (d.nature !== op.nature) {
        throw new RegleMetierError("La nature d'une opération ne se change pas : annulez-la et ressaisissez.", 'E_NATURE')
      }
      await OperationService.controler(d, Boolean(fichier) || Boolean(op.justificatif), trx)

      const avant = photo(op)
      op.merge({
        montant: d.montant,
        libelle: d.libelle.trim(),
        reference: d.reference?.trim() || null,
        banque: d.banque?.trim() || null,
        tiersId: d.tiersId ?? null,
        compte: d.compte ?? null,
        modeReglementId: d.modeReglementId,
      })
      /* Un nouveau justificatif s'ajoute ; l'ancien fichier est gardé sur le disque pour l'audit */
      if (fichier) op.justificatif = await OperationService.rangerJustificatif(fichier, randomUUID())
      await op.save()

      await AuditService.log({
        user,
        action: 'operation_modifiee',
        entite: 'operation',
        entiteId: op.id,
        avant,
        apres: photo(op),
        ip,
        trx,
      })
      return op
    })
  }

  /** Annulation : crée l'opération inverse dans la journée ouverte de la même caisse */
  static async annuler(user: User, operationId: number, motif: string, ip?: string) {
    return db.transaction(async (trx) => {
      const op = await Operation.query({ client: trx }).where('id', operationId).forUpdate().firstOrFail()
      verifierAccesCaisse(user, op.caisseId)
      const dejaAnnulee = Boolean(await Operation.query({ client: trx }).where('annule_id', op.id).first())
      verifierAnnulable(op.estContrePassation, dejaAnnulee)

      const journee = await JourneeService.courante(op.caisseId, trx)
      if (!journee) {
        throw new RegleMetierError(
          "Aucune journée n'est ouverte sur cette caisse : ouvrez la journée pour enregistrer l'annulation.",
          'E_PAS_OUVERTE'
        )
      }
      await Journee.query({ client: trx }).where('id', journee.id).forUpdate().firstOrFail()
      verifierAction('annuler_operation', journee.statut, user.role)

      const uuid = randomUUID()
      const inverse = await Operation.create(
        {
          uuid,
          caisseId: op.caisseId,
          journeeId: journee.id,
          numero: await OperationService.numeroSuivant(op.caisseId, trx),
          nature: op.nature,
          date: aujourdhui(),
          montant: op.montant,
          libelle: `Annul. pièce ${op.numero}`.slice(0, 35),
          reference: op.reference,
          banque: op.banque,
          tiersId: op.tiersId,
          compte: op.compte,
          modeReglementId: op.modeReglementId,
          justificatif: null,
          statut: 'brouillon',
          annuleId: op.id,
          motifAnnulation: motif.trim(),
          saisiePar: user.id,
          posteId: HttpContext.get()?.poste?.id ?? null,
        },
        { client: trx }
      )
      await AuditService.log({
        user,
        action: 'operation_annulee',
        entite: 'operation',
        entiteId: op.id,
        avant: photo(op),
        apres: { annulation: photo(inverse), motif },
        ip,
        trx,
      })
      return inverse
    })
  }

  /**
   * N° de pièce interne suivant pour la caisse. Le verrou sur la ligne de la caisse
   * empêche deux saisies simultanées de prendre le même numéro (même principe que
   * le compteur de P_COLREGLEMENT relevé au Profiler).
   */
  private static async numeroSuivant(caisseId: number, trx: TransactionClientContract) {
    await trx.from('caisses').where('id', caisseId).forUpdate().select('id')
    const r = await trx.from('operations').where('caisse_id', caisseId).max('numero as max').first()
    return Number(r?.max ?? 0) + 1
  }
}
