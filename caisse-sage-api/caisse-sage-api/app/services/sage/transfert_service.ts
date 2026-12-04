/*
| Étape 5 — Transfert des opérations validées vers Sage, par lots.
|
| Une opération part vers Sage si :
|   - son statut est « validée » (sa journée a été validée par le responsable) ;
|   - elle n'a pas encore de cbMarq Sage.
| Chaque opération est écrite dans sa propre transaction Sage : une erreur sur
| l'une n'empêche pas les autres. Le résultat est gardé dans le lot (table transferts)
| et sur l'opération (transfert_erreur).
*/
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import caisseConfig from '#config/caisse'
import sageConfig from '#config/sage'
import Operation from '#models/operation'
import Journal from '#models/journal'
import Transfert, { type DetailTransfert } from '#models/transfert'
import type User from '#models/user'
import AuditService, { photo } from '#services/audit_service'
import SageConnecteur, { verifierEcritureActive } from '#services/sage/connecteur'
import { RegleMetierError } from '#domain/types'
import { ErreurTransfert, type ContexteCaisse, type OperationATransferer } from '#domain/sage_creglement'

export interface FiltreTransfert {
  caisseId?: number
  du?: string
  au?: string
  operationIds?: number[]
}

/** Opération de l'application → données attendues par le domaine */
export function versOperationATransferer(o: Operation): OperationATransferer {
  return {
    numero: o.numero,
    nature: o.nature,
    montant: o.montant,
    libelle: o.libelle,
    reference: o.reference,
    date: o.date.toISODate()!,
    heure: o.createdAt.setZone(caisseConfig.fuseau).toFormat('HH:mm:ss'),
    contrePassation: o.annuleId !== null,
    tiers: o.tiers ? { ctNum: o.tiers.sageCtNum, compteCollectif: o.tiers.compteCollectif } : null,
    compte: o.compte,
    modeSageIndice: o.modeReglement.sageIndice,
  }
}

export async function contexteCaisse(o: Operation): Promise<ContexteCaisse> {
  const caisse = o.caisse
  if (!caisse.journalCode) {
    throw new ErreurTransfert(`La caisse ${caisse.intitule} n'a pas de journal dans Sage.`, 'E_JOURNAL')
  }
  const journal = await Journal.findBy('sage_jo_num', caisse.journalCode)
  return {
    caNo: caisse.sageCaNo,
    journal: caisse.journalCode,
    compteTresorerie: journal?.compteTresorerie ?? null,
    /* Le caissier Sage lié à l'utilisateur qui a saisi, sinon celui de la caisse */
    caissierNo: o.auteur?.collaborateur?.sageCoNo ?? caisse.sageCaissierNo ?? 0,
  }
}

export default class TransfertService {
  /** Opérations prêtes à partir (sans rien écrire) : sert à l'écran et à la commande */
  static aTransferer(f: FiltreTransfert) {
    const q = Operation.query()
      .where('statut', 'validee')
      .whereNull('sage_cbmarq')
      .preload('caisse')
      .preload('tiers')
      .preload('modeReglement')
      .preload('auteur', (a) => a.preload('collaborateur'))
      .orderBy('caisse_id')
      .orderBy('date')
      .orderBy('numero')
      .limit(sageConfig.tailleLot)
    if (sageConfig.journeesValideesSeulement) {
      q.whereHas('journee', (j) => j.where('statut', 'validee'))
    }
    if (f.caisseId) q.where('caisse_id', f.caisseId)
    if (f.du) q.where('date', '>=', f.du)
    if (f.au) q.where('date', '<=', f.au)
    if (f.operationIds?.length) q.whereIn('id', f.operationIds)
    return q
  }

  static async lancer(user: User | null, f: FiltreTransfert, ip?: string): Promise<Transfert> {
    verifierEcritureActive()

    /* Un seul lot à la fois */
    const enCours = await Transfert.query()
      .where('statut', 'en_cours')
      .where('debut', '>', DateTime.now().minus({ hours: 1 }).toSQL()!)
      .first()
    if (enCours) {
      throw new RegleMetierError(`Un transfert est déjà en cours (lot n°${enCours.id}).`, 'E_TRANSFERT_EN_COURS')
    }

    const lot = await Transfert.create({
      lancePar: user?.id ?? null,
      statut: 'en_cours',
      caisseId: f.caisseId ?? null,
      du: f.du ? DateTime.fromISO(f.du) : null,
      au: f.au ? DateTime.fromISO(f.au) : null,
      nbEcrites: 0,
      nbRattachees: 0,
      nbErreurs: 0,
      debut: DateTime.now(),
    })

    const detail: DetailTransfert[] = []
    const connecteur = new SageConnecteur()

    try {
      const ops = await TransfertService.aTransferer(f)
      for (const o of ops) {
        try {
          const r = await db.transaction(async (trx) => {
            /* Verrou sur l'opération : deux lots ne peuvent pas l'écrire deux fois */
            const fraiche = await Operation.query({ client: trx }).where('id', o.id).forUpdate().firstOrFail()
            if (fraiche.statut !== 'validee' || fraiche.sageCbmarq !== null) return null

            const avant = photo(fraiche)
            const res = await connecteur.ecrire(versOperationATransferer(o), await contexteCaisse(o))

            fraiche.merge({
              statut: 'transferee',
              sageRgNo: res.rgNo,
              sagePiece: res.piece,
              sageCbmarq: res.cbMarq,
              sageMarqueur: res.marqueur,
              transfertId: lot.id,
              transfertErreur: null,
              transfereeLe: DateTime.now(),
            })
            await fraiche.useTransaction(trx).save()
            await AuditService.log({
              user,
              action: res.resultat === 'ecrite' ? 'operation.transferee' : 'operation.rattachee',
              entite: 'operation',
              entiteId: fraiche.id,
              avant,
              apres: photo(fraiche),
              ip,
              trx,
            })
            return res
          })
          if (!r) continue
          detail.push({ operationId: o.id, numero: o.numero, resultat: r.resultat, rgNo: r.rgNo, piece: r.piece, cbMarq: r.cbMarq })
          if (r.resultat === 'ecrite') lot.nbEcrites++
          else lot.nbRattachees++
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e)
          await Operation.query().where('id', o.id).update({ transfert_erreur: message })
          detail.push({ operationId: o.id, numero: o.numero, resultat: 'erreur', message })
          lot.nbErreurs++
          /* Écriture désactivée ou base injoignable : inutile de continuer */
          if (e instanceof ErreurTransfert && e.code === 'E_ECRITURE_INACTIVE') throw e
          if (/ECONNREFUSED|ETIMEOUT|ESOCKET|Login failed/i.test(message)) throw e
        }
      }
      lot.statut = lot.nbErreurs ? 'erreurs' : 'termine'
    } catch (e) {
      lot.statut = 'echec'
      lot.message = e instanceof Error ? e.message : String(e)
    }

    lot.detail = detail
    lot.fin = DateTime.now()
    await lot.save()
    await AuditService.log({
      user,
      action: 'transfert.lot',
      entite: 'transfert',
      entiteId: lot.id,
      avant: null,
      apres: { statut: lot.statut, ecrites: lot.nbEcrites, rattachees: lot.nbRattachees, erreurs: lot.nbErreurs },
      ip,
    })
    return lot
  }
}
