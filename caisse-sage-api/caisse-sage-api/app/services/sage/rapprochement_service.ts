/*
| Étape 5 — Rapprochement application ↔ F_CREGLEMENT ↔ F_ECRITUREC.
| Lecture seule côté Sage. Côté application, passe au statut « comptabilisée »
| les opérations dont l'écriture comptable est retrouvée avec le bon montant.
*/
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Operation from '#models/operation'
import Caisse from '#models/caisse'
import Rapprochement from '#models/rapprochement'
import type User from '#models/user'
import AuditService from '#services/audit_service'
import SageConnecteur from '#services/sage/connecteur'
import { estMarqueur, rapprocher } from '#domain/rapprochement'

export interface FiltreRapprochement {
  caisseId?: number
  du: string
  au: string
}

export default class RapprochementService {
  static async lancer(user: User | null, f: FiltreRapprochement, ip?: string): Promise<Rapprochement> {
    const q = Operation.query()
      .whereIn('statut', ['transferee', 'comptabilisee'])
      .where('date', '>=', f.du)
      .where('date', '<=', f.au)
    if (f.caisseId) q.where('caisse_id', f.caisseId)
    const ops = await q

    const caisses = f.caisseId ? await Caisse.query().where('id', f.caisseId) : await Caisse.all()
    const cbMarqs = ops.map((o) => o.sageCbmarq).filter((n): n is number => n !== null)

    const [lues, marquees] = await Promise.all([
      SageConnecteur.lireParCbMarq(cbMarqs),
      SageConnecteur.lireMarquees(caisses.map((c) => c.sageCaNo), f.du, f.au),
    ])
    const parMarq = new Map<number, any>()
    for (const l of [...lues, ...marquees]) parMarq.set(Number(l.cbMarq), l)
    const sage = [...parMarq.values()].map((l) => ({
      cbMarq: Number(l.cbMarq),
      RG_Reference: l.RG_Reference ? String(l.RG_Reference).trim() : null,
      RG_Montant: Number(l.RG_Montant),
      RG_Compta: Number(l.RG_Compta),
      EC_No: l.EC_No ? Number(l.EC_No) : null,
    }))

    /* Montant de l'écriture, signé comme RG_Montant (négatif pour une annulation) */
    const signe = new Map(sage.filter((s) => s.EC_No).map((s) => [s.EC_No!, Math.sign(s.RG_Montant) || 1]))
    const ecritures = (await SageConnecteur.lireEcritures([...signe.keys()])).map((e) => ({
      EC_No: Number(e.EC_No),
      montant: Number(e.EC_Montant) * (signe.get(Number(e.EC_No)) ?? 1),
    }))

    const r = rapprocher(
      ops.map((o) => ({
        id: o.id,
        numero: o.numero,
        montant: o.annuleId !== null ? -o.montant : o.montant,
        cbMarq: o.sageCbmarq,
        marqueur: o.sageMarqueur,
      })),
      sage,
      ecritures,
      estMarqueur
    )

    return db.transaction(async (trx) => {
      const maintenant = DateTime.now()
      for (const a of r.aComptabiliser) {
        await Operation.query({ client: trx })
          .where('id', a.operationId)
          .where('statut', 'transferee')
          .update({ statut: 'comptabilisee', sage_ec_no: a.ecNo, comptabilisee_le: maintenant.toSQL() })
      }
      const rap = await Rapprochement.create(
        {
          lancePar: user?.id ?? null,
          caisseId: f.caisseId ?? null,
          du: DateTime.fromISO(f.du),
          au: DateTime.fromISO(f.au),
          totalApplication: r.totaux.application,
          totalSage: r.totaux.sage,
          totalComptabilite: r.totaux.comptabilite,
          equilibre: r.equilibre,
          nbComptabilisees: r.aComptabiliser.length,
          detail: { compte: r.compte, lignes: r.lignes },
        },
        { client: trx }
      )
      await AuditService.log({
        user,
        action: 'rapprochement',
        entite: 'rapprochement',
        entiteId: rap.id,
        apres: { equilibre: r.equilibre, compte: r.compte, totaux: r.totaux },
        ip,
        trx,
      })
      return rap
    })
  }
}
