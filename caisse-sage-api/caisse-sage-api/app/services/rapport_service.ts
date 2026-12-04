/*
| Étape 4 — Rapports : charge les journées et opérations d'une période puis
| délègue le calcul au domaine (app/domain/rapports.ts) et la mise en forme aux
| exports PDF / Excel.
*/
import { DateTime } from 'luxon'
import env from '#start/env'
import caisseConfig from '#config/caisse'
import Journee from '#models/journee'
import Operation from '#models/operation'
import type User from '#models/user'
import {
  documentJournal,
  documentRecap,
  formatDate,
  journalDeCaisse,
  recapitulatif,
  type AxeRecap,
  type DocumentTabulaire,
  type JourneeRapport,
  type OperationRapport,
} from '#domain/rapports'
import { documentPdf } from '#services/exports/pdf'
import { classeurXlsx } from '#services/exports/xlsx'

export interface FiltreRapport {
  caisseId?: number
  du: string
  au: string
}

export type FormatExport = 'json' | 'pdf' | 'xlsx'

function versOperationRapport(o: Operation): OperationRapport {
  return {
    id: o.id,
    numero: o.numero,
    date: o.date.toISODate()!,
    heure: o.createdAt.setZone(caisseConfig.fuseau).toFormat('HH:mm'),
    nature: o.nature,
    libelle: o.libelle,
    reference: o.reference,
    tiers: o.tiers ? `${o.tiers.sageCtNum} - ${o.tiers.intitule}` : null,
    compte: o.compte,
    mode: o.modeReglement?.intitule ?? '',
    especes: Boolean(o.modeReglement?.especes),
    montant: o.montant,
    contrePassation: o.annuleId !== null,
    statut: o.statut,
    caissier: o.auteur?.nom ?? '',
  }
}

export default class RapportService {
  /** Un caissier ne voit que sa caisse, quels que soient les filtres envoyés */
  static filtreDroits(user: User, f: FiltreRapport): FiltreRapport {
    return user.role === 'caissier' ? { ...f, caisseId: user.caisseId ?? 0 } : f
  }

  static periode(f: FiltreRapport) {
    return f.du === f.au ? `journée du ${formatDate(f.du)}` : `du ${formatDate(f.du)} au ${formatDate(f.au)}`
  }

  static entete(f: FiltreRapport, caisse?: string) {
    const societe = env.get('SOCIETE') ?? 'Société'
    return { societe: caisse ? `${societe} — caisse ${caisse}` : societe, periode: RapportService.periode(f) }
  }

  static async journees(f: FiltreRapport): Promise<JourneeRapport[]> {
    const q = Journee.query()
      .where('date', '>=', f.du)
      .where('date', '<=', f.au)
      .preload('caisse')
      .preload('operations', (o) => o.preload('tiers').preload('modeReglement').preload('auteur'))
      .orderBy('date')
    if (f.caisseId) q.where('caisse_id', f.caisseId)
    const rows = await q
    return rows.map((j) => ({
      id: j.id,
      caisse: j.caisse.intitule,
      date: j.date.toISODate()!,
      statut: j.statut,
      fond: j.fondOuverture,
      compteEspeces: j.compteEspeces,
      ecart: j.ecart,
      commentaireEcart: j.commentaireEcart,
      operations: j.operations.map(versOperationRapport),
    }))
  }

  static async operations(f: FiltreRapport): Promise<OperationRapport[]> {
    const q = Operation.query()
      .where('date', '>=', f.du)
      .where('date', '<=', f.au)
      .preload('tiers')
      .preload('modeReglement')
      .preload('auteur')
    if (f.caisseId) q.where('caisse_id', f.caisseId)
    return (await q).map(versOperationRapport)
  }

  static async journal(f: FiltreRapport) {
    const journees = await RapportService.journees(f)
    const journal = journalDeCaisse(journees)
    const caisse = f.caisseId ? journees[0]?.caisse : undefined
    return { journal, document: documentJournal(journal, RapportService.entete(f, caisse)) }
  }

  static async recap(f: FiltreRapport, axe: AxeRecap) {
    const recap = recapitulatif(await RapportService.operations(f), axe)
    return { recap, document: documentRecap(recap, RapportService.entete(f)) }
  }

  /** Transforme un document en fichier : { contenu, type, nom } */
  static async exporter(doc: DocumentTabulaire, format: 'pdf' | 'xlsx', nomBase: string) {
    if (format === 'pdf') {
      const imprime = DateTime.now().setZone(caisseConfig.fuseau).toFormat("dd/MM/yyyy 'à' HH:mm")
      return {
        contenu: Buffer.from(await documentPdf(doc, imprime)),
        type: 'application/pdf',
        nom: `${nomBase}.pdf`,
      }
    }
    return {
      contenu: classeurXlsx(doc, doc.titre),
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      nom: `${nomBase}.xlsx`,
    }
  }
}
