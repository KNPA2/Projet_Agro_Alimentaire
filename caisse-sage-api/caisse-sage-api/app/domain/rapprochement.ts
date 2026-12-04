/*
| Étape 5 — Rapprochement à trois niveaux :
|   application  ↔  F_CREGLEMENT (Sage, gestion)  ↔  F_ECRITUREC (Sage, comptabilité)
|
| Pour chaque opération transférée, on vérifie que la ligne existe toujours
| dans Sage avec le même montant, puis si elle a été comptabilisée (RG_Compta,
| EC_No) et si l'écriture comptable porte le même montant.
| On signale aussi les lignes Sage qui portent un marqueur de l'application
| mais qu'aucune opération ne connaît (orphelines).
*/

export interface OperationRapprochement {
  id: number
  numero: number
  /** Montant signé tel qu'écrit dans RG_Montant (négatif pour une annulation) */
  montant: number
  cbMarq: number | null
  marqueur: string | null
}

export interface LigneSage {
  cbMarq: number
  RG_Reference: string | null
  RG_Montant: number
  RG_Compta: number
  EC_No: number | null
}

/** Montant de l'écriture de trésorerie liée à un règlement (côté caisse) */
export interface EcritureSage {
  EC_No: number
  montant: number
}

export const ETATS_RAPPROCHEMENT = [
  'ok', // présente dans Sage, même montant, comptabilisée avec le même montant
  'non_comptabilisee', // présente et identique, pas encore comptabilisée
  'absente_sage', // l'application dit « transférée » mais la ligne n'existe plus
  'montant_sage_different',
  'ecriture_absente', // RG_Compta = 1 mais EC_No introuvable dans F_ECRITUREC
  'montant_compta_different',
  'orpheline_sage', // ligne Sage avec un marqueur de l'application inconnu
] as const
export type EtatRapprochement = (typeof ETATS_RAPPROCHEMENT)[number]

export interface LigneRapprochement {
  operationId: number | null
  numero: number | null
  cbMarq: number | null
  etat: EtatRapprochement
  montantApp: number | null
  montantSage: number | null
  montantCompta: number | null
  ecNo: number | null
}

export interface Rapprochement {
  lignes: LigneRapprochement[]
  totaux: { application: number; sage: number; comptabilite: number }
  /** Nombre de lignes par état */
  compte: Record<EtatRapprochement, number>
  /** Opérations à passer au statut « comptabilisée » : id → EC_No */
  aComptabiliser: { operationId: number; ecNo: number }[]
  equilibre: boolean
}

export function rapprocher(
  operations: OperationRapprochement[],
  sage: LigneSage[],
  ecritures: EcritureSage[],
  estMarqueurApp: (ref: string | null) => boolean
): Rapprochement {
  const parMarq = new Map(sage.map((s) => [s.cbMarq, s]))
  const ecr = new Map<number, number>()
  for (const e of ecritures) ecr.set(e.EC_No, (ecr.get(e.EC_No) ?? 0) + e.montant)
  const connus = new Set<number>()

  const lignes: LigneRapprochement[] = []
  const aComptabiliser: Rapprochement['aComptabiliser'] = []
  const totaux = { application: 0, sage: 0, comptabilite: 0 }

  for (const op of [...operations].sort((a, b) => a.numero - b.numero)) {
    totaux.application += op.montant
    const s = op.cbMarq !== null ? parMarq.get(op.cbMarq) : undefined
    const base = { operationId: op.id, numero: op.numero, cbMarq: op.cbMarq, montantApp: op.montant }
    if (!s) {
      lignes.push({ ...base, etat: 'absente_sage', montantSage: null, montantCompta: null, ecNo: null })
      continue
    }
    connus.add(s.cbMarq)
    totaux.sage += s.RG_Montant
    if (s.RG_Montant !== op.montant) {
      lignes.push({ ...base, etat: 'montant_sage_different', montantSage: s.RG_Montant, montantCompta: null, ecNo: s.EC_No })
      continue
    }
    if (!s.RG_Compta || !s.EC_No) {
      lignes.push({ ...base, etat: 'non_comptabilisee', montantSage: s.RG_Montant, montantCompta: null, ecNo: null })
      continue
    }
    const mc = ecr.get(s.EC_No)
    if (mc === undefined) {
      lignes.push({ ...base, etat: 'ecriture_absente', montantSage: s.RG_Montant, montantCompta: null, ecNo: s.EC_No })
      continue
    }
    totaux.comptabilite += mc
    const etat: EtatRapprochement = mc === s.RG_Montant ? 'ok' : 'montant_compta_different'
    lignes.push({ ...base, etat, montantSage: s.RG_Montant, montantCompta: mc, ecNo: s.EC_No })
    if (etat === 'ok') aComptabiliser.push({ operationId: op.id, ecNo: s.EC_No })
  }

  for (const s of sage) {
    if (connus.has(s.cbMarq) || !estMarqueurApp(s.RG_Reference)) continue
    totaux.sage += s.RG_Montant
    lignes.push({
      operationId: null,
      numero: null,
      cbMarq: s.cbMarq,
      etat: 'orpheline_sage',
      montantApp: null,
      montantSage: s.RG_Montant,
      montantCompta: null,
      ecNo: s.EC_No,
    })
  }

  const compte = Object.fromEntries(ETATS_RAPPROCHEMENT.map((e) => [e, 0])) as Record<EtatRapprochement, number>
  for (const l of lignes) compte[l.etat]++

  const equilibre = lignes.every((l) => l.etat === 'ok' || l.etat === 'non_comptabilisee')
  return { lignes, totaux, compte, aComptabiliser, equilibre }
}

/** Reconnaît le marqueur CS<caisse>-<numéro> écrit dans RG_Reference */
export const MOTIF_MARQUEUR = /^CS\d+-\d{6,}$/
export const estMarqueur = (ref: string | null) => Boolean(ref && MOTIF_MARQUEUR.test(ref.trim()))
