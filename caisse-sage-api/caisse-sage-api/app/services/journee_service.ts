/*
| Journées de caisse : ouverture, solde, clôture avec comptage, réouverture, validation.
| Toutes les actions passent par une transaction et laissent une ligne d'audit.
*/
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import caisseConfig from '#config/caisse'
import Journee from '#models/journee'
import Operation from '#models/operation'
import Comptage from '#models/comptage'
import Caisse from '#models/caisse'
import type User from '#models/user'
import AuditService, { photo } from '#services/audit_service'
import { RegleMetierError } from '#domain/types'
import { calculerSolde, verifierAction, verifierCloture, type Solde } from '#domain/regles'
import { totalComptage, type LigneComptage } from '#domain/billetage'

export const aujourdhui = () => DateTime.now().setZone(caisseConfig.fuseau).startOf('day')

export function verifierAccesCaisse(user: User, caisseId: number) {
  if (!user.peutUtiliserCaisse(caisseId)) {
    throw new RegleMetierError("Vous n'avez pas accès à cette caisse.", 'E_DROIT')
  }
}

export default class JourneeService {
  /** Journée ouverte d'une caisse, ou null */
  static courante(caisseId: number, trx?: TransactionClientContract) {
    return Journee.query({ client: trx }).where('caisse_id', caisseId).where('statut', 'ouverte').first()
  }

  /** Fond repris : le comptage de la dernière journée clôturée ou validée de la caisse */
  static async fondRepris(caisseId: number, trx?: TransactionClientContract): Promise<number | null> {
    const derniere = await Journee.query({ client: trx })
      .where('caisse_id', caisseId)
      .whereNotNull('compte_especes')
      .orderBy('date', 'desc')
      .first()
    return derniere ? derniere.compteEspeces : null
  }

  /** Calcule le solde théorique d'une journée à partir de ses opérations */
  static async solde(journee: Journee, trx?: TransactionClientContract): Promise<Solde> {
    const ops = await Operation.query({ client: trx }).where('journee_id', journee.id).preload('modeReglement')
    return calculerSolde(
      journee.fondOuverture,
      ops.map((o) => ({
        nature: o.nature,
        montant: o.montant,
        especes: o.modeReglement.especes,
        contrePassation: o.estContrePassation,
      }))
    )
  }

  static async ouvrir(user: User, caisseId: number, fondSaisi: number | null | undefined, ip?: string) {
    verifierAccesCaisse(user, caisseId)

    return db.transaction(async (trx) => {
      /* Verrou sur la caisse : deux ouvertures simultanées ne peuvent pas passer */
      const caisse = await Caisse.query({ client: trx }).where('id', caisseId).forUpdate().firstOrFail()
      if (!caisse.actif) throw new RegleMetierError("Cette caisse n'existe plus dans Sage.", 'E_CAISSE')

      if (await JourneeService.courante(caisseId, trx)) {
        throw new RegleMetierError('Une journée est déjà ouverte sur cette caisse.', 'E_DEJA_OUVERTE')
      }

      const date = aujourdhui()
      const existante = await Journee.query({ client: trx })
        .where('caisse_id', caisseId)
        .where('date', date.toISODate()!)
        .first()
      if (existante) {
        throw new RegleMetierError(
          existante.statut === 'validee'
            ? "La journée d'aujourd'hui est déjà validée sur cette caisse."
            : "La journée d'aujourd'hui est déjà clôturée : demandez au responsable de la rouvrir.",
          'E_JOURNEE_EXISTE'
        )
      }

      /* Le fond est repris de la dernière clôture. Il ne se saisit qu'à la toute première ouverture. */
      const repris = await JourneeService.fondRepris(caisseId, trx)
      let fond: number
      if (repris !== null) {
        if (fondSaisi !== undefined && fondSaisi !== null && fondSaisi !== repris) {
          throw new RegleMetierError(
            `Le fond est repris de la dernière clôture (${repris} FCFA) : il ne se modifie pas.`,
            'E_FOND',
            'fond'
          )
        }
        fond = repris
      } else {
        if (user.role === 'caissier') {
          throw new RegleMetierError(
            'Première ouverture de cette caisse : le fond initial doit être saisi par le responsable.',
            'E_FOND',
            'fond'
          )
        }
        if (fondSaisi === undefined || fondSaisi === null || !Number.isInteger(fondSaisi) || fondSaisi < 0) {
          throw new RegleMetierError('Saisissez le fond de caisse initial.', 'E_FOND', 'fond')
        }
        fond = fondSaisi
      }

      const journee = await Journee.create(
        {
          caisseId,
          date,
          statut: 'ouverte',
          fondOuverture: fond,
          ouvertePar: user.id,
          ouverteLe: DateTime.now(),
        },
        { client: trx }
      )
      await AuditService.log({
        user,
        action: 'journee_ouverte',
        entite: 'journee',
        entiteId: journee.id,
        apres: { ...photo(journee), fondRepris: repris !== null },
        ip,
        trx,
      })
      return journee
    })
  }

  static async cloturer(
    user: User,
    journeeId: number,
    lignes: LigneComptage[],
    commentaire: string | null | undefined,
    ip?: string
  ) {
    return db.transaction(async (trx) => {
      const journee = await Journee.query({ client: trx }).where('id', journeeId).forUpdate().firstOrFail()
      verifierAccesCaisse(user, journee.caisseId)
      verifierAction('cloturer', journee.statut, user.role)

      const solde = await JourneeService.solde(journee, trx)
      const compte = totalComptage(lignes)
      const ecart = verifierCloture(solde.theoriqueEspeces, compte, commentaire)

      const avant = photo(journee)
      await Comptage.query({ client: trx }).where('journee_id', journee.id).delete()
      await Comptage.createMany(
        lignes
          .filter((l) => l.quantite > 0)
          .map((l) => ({ journeeId: journee.id, type: l.type, valeur: l.valeur, quantite: l.quantite })),
        { client: trx }
      )

      journee.merge({
        statut: 'cloturee',
        theoriqueEspeces: solde.theoriqueEspeces,
        compteEspeces: compte,
        ecart,
        commentaireEcart: ecart !== 0 ? commentaire!.trim() : (commentaire?.trim() || null),
        clotureePar: user.id,
        clotureeLe: DateTime.now(),
      })
      await journee.save()

      await AuditService.log({
        user,
        action: 'journee_cloturee',
        entite: 'journee',
        entiteId: journee.id,
        avant,
        apres: { ...photo(journee), comptage: lignes.filter((l) => l.quantite > 0) },
        ip,
        trx,
      })
      return { journee, solde }
    })
  }

  /** Le responsable rouvre une journée clôturée (non validée), par exemple pour corriger une saisie */
  static async rouvrir(user: User, journeeId: number, motif: string, ip?: string) {
    return db.transaction(async (trx) => {
      const journee = await Journee.query({ client: trx }).where('id', journeeId).forUpdate().firstOrFail()
      verifierAction('rouvrir', journee.statut, user.role)

      if (await JourneeService.courante(journee.caisseId, trx)) {
        throw new RegleMetierError(
          'Une autre journée est ouverte sur cette caisse : clôturez-la avant de rouvrir celle-ci.',
          'E_DEJA_OUVERTE'
        )
      }
      /* On ne rouvre pas une journée dont le fond a déjà servi à une journée suivante */
      const suivante = await Journee.query({ client: trx })
        .where('caisse_id', journee.caisseId)
        .where('date', '>', journee.date.toISODate()!)
        .first()
      if (suivante) {
        throw new RegleMetierError(
          'Une journée plus récente existe sur cette caisse : celle-ci ne peut plus être rouverte.',
          'E_JOURNEE_SUIVANTE'
        )
      }

      const avant = photo(journee)
      await Comptage.query({ client: trx }).where('journee_id', journee.id).delete()
      journee.merge({
        statut: 'ouverte',
        theoriqueEspeces: null,
        compteEspeces: null,
        ecart: null,
        commentaireEcart: null,
        clotureePar: null,
        clotureeLe: null,
      })
      await journee.save()
      await AuditService.log({
        user,
        action: 'journee_rouverte',
        entite: 'journee',
        entiteId: journee.id,
        avant,
        apres: { ...photo(journee), motif },
        ip,
        trx,
      })
      return journee
    })
  }

  /** Validation par le responsable : la journée est verrouillée, ses opérations passent « validées » */
  static async valider(user: User, journeeId: number, ip?: string) {
    return db.transaction(async (trx) => {
      const journee = await Journee.query({ client: trx }).where('id', journeeId).forUpdate().firstOrFail()
      verifierAction('valider', journee.statut, user.role)

      const avant = photo(journee)
      journee.merge({ statut: 'validee', valideePar: user.id, valideeLe: DateTime.now() })
      await journee.save()
      const nb = await Operation.query({ client: trx })
        .where('journee_id', journee.id)
        .where('statut', 'brouillon')
        .update({ statut: 'validee', updated_at: DateTime.now().toSQL() })

      await AuditService.log({
        user,
        action: 'journee_validee',
        entite: 'journee',
        entiteId: journee.id,
        avant,
        apres: { ...photo(journee), operationsValidees: Array.isArray(nb) ? nb[0] : nb },
        ip,
        trx,
      })
      return journee
    })
  }
}
