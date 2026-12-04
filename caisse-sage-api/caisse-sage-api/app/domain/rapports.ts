/*
| Rapports de caisse (étape 4) : journal de caisse et récapitulatifs.
| Fonctions pures : elles reçoivent des données déjà chargées et rendent des
| tableaux prêts à afficher, à imprimer (PDF) ou à exporter (Excel).
*/
import { LIBELLES_NATURE, SENS } from './types.js'
import type { Nature, StatutJournee, StatutOperation } from './types.js'

export interface OperationRapport {
  id: number
  numero: number
  date: string // AAAA-MM-JJ
  heure: string // HH:mm
  nature: Nature
  libelle: string
  reference: string | null
  tiers: string | null // "CT_Num - intitulé"
  compte: string | null
  mode: string
  especes: boolean
  montant: number
  contrePassation: boolean
  statut: StatutOperation
  caissier: string
}

export interface JourneeRapport {
  id: number
  caisse: string
  date: string
  statut: StatutJournee
  fond: number
  compteEspeces: number | null
  ecart: number | null
  commentaireEcart: string | null
  operations: OperationRapport[]
}

export interface LigneJournal {
  numero: number
  date: string
  heure: string
  nature: string
  libelle: string
  tiersOuCompte: string
  mode: string
  /** Montant qui entre dans la caisse (tous modes) */
  entree: number
  /** Montant qui sort de la caisse (tous modes) */
  sortie: number
  /** Solde espèces après l'opération ; inchangé pour les autres modes */
  soldeEspeces: number
  statut: StatutOperation
  caissier: string
  annulation: boolean
}

export interface SectionJournal {
  journeeId: number
  caisse: string
  date: string
  statut: StatutJournee
  fond: number
  lignes: LigneJournal[]
  totalEntrees: number
  totalSorties: number
  entreesEspeces: number
  sortiesEspeces: number
  theoriqueEspeces: number
  compteEspeces: number | null
  ecart: number | null
  commentaireEcart: string | null
}

export interface JournalDeCaisse {
  sections: SectionJournal[]
  totalEntrees: number
  totalSorties: number
  nombreOperations: number
}

/** Effet signé d'une opération sur la caisse (+ entre, - sort) */
function effetSigne(op: Pick<OperationRapport, 'nature' | 'montant' | 'contrePassation'>) {
  return SENS[op.nature] * op.montant * (op.contrePassation ? -1 : 1)
}

function trier<T extends { date: string; numero: number }>(liste: T[]): T[] {
  return [...liste].sort((a, b) => (a.date === b.date ? a.numero - b.numero : a.date < b.date ? -1 : 1))
}

/**
 * Journal de caisse : une section par journée (chaque journée repart de son
 * fond), les opérations dans l'ordre des numéros, le solde espèces courant,
 * puis le théorique, le comptage et l'écart.
 */
export function journalDeCaisse(journees: JourneeRapport[]): JournalDeCaisse {
  const sections: SectionJournal[] = []
  let totalEntrees = 0
  let totalSorties = 0
  let nombre = 0

  const ordonnees = [...journees].sort((a, b) => (a.date === b.date ? a.caisse.localeCompare(b.caisse) : a.date < b.date ? -1 : 1))

  for (const j of ordonnees) {
    let solde = j.fond
    let entrees = 0
    let sorties = 0
    let entreesEsp = 0
    let sortiesEsp = 0
    const lignes: LigneJournal[] = []

    for (const op of trier(j.operations)) {
      const e = effetSigne(op)
      if (e >= 0) entrees += e
      else sorties += -e
      if (op.especes) {
        solde += e
        if (e >= 0) entreesEsp += e
        else sortiesEsp += -e
      }
      lignes.push({
        numero: op.numero,
        date: op.date,
        heure: op.heure,
        nature: (op.contrePassation ? 'Annulation ' : '') + LIBELLES_NATURE[op.nature].toLowerCase(),
        libelle: op.libelle,
        tiersOuCompte: op.tiers ?? op.compte ?? '',
        mode: op.mode,
        entree: e > 0 ? e : 0,
        sortie: e < 0 ? -e : 0,
        soldeEspeces: solde,
        statut: op.statut,
        caissier: op.caissier,
        annulation: op.contrePassation,
      })
    }
    for (const l of lignes) l.nature = l.nature.charAt(0).toUpperCase() + l.nature.slice(1)

    sections.push({
      journeeId: j.id,
      caisse: j.caisse,
      date: j.date,
      statut: j.statut,
      fond: j.fond,
      lignes,
      totalEntrees: entrees,
      totalSorties: sorties,
      entreesEspeces: entreesEsp,
      sortiesEspeces: sortiesEsp,
      theoriqueEspeces: solde,
      compteEspeces: j.compteEspeces,
      ecart: j.ecart,
      commentaireEcart: j.commentaireEcart,
    })
    totalEntrees += entrees
    totalSorties += sorties
    nombre += lignes.length
  }

  return { sections, totalEntrees, totalSorties, nombreOperations: nombre }
}

/* ------------------------------------------------------------------ */
/* Récapitulatifs                                                      */
/* ------------------------------------------------------------------ */

export const AXES_RECAP = ['nature', 'mode', 'jour', 'caissier', 'compte'] as const
export type AxeRecap = (typeof AXES_RECAP)[number]

export const LIBELLES_AXE: Record<AxeRecap, string> = {
  nature: 'Nature',
  mode: 'Mode de règlement',
  jour: 'Jour',
  caissier: 'Caissier',
  compte: 'Tiers / compte',
}

export interface LigneRecap {
  cle: string
  libelle: string
  nombre: number
  entrees: number
  sorties: number
  net: number
}

export interface Recapitulatif {
  axe: AxeRecap
  lignes: LigneRecap[]
  total: Omit<LigneRecap, 'cle' | 'libelle'>
}

function cleEtLibelle(op: OperationRapport, axe: AxeRecap): [string, string] {
  switch (axe) {
    case 'nature':
      return [op.nature, LIBELLES_NATURE[op.nature]]
    case 'mode':
      return [op.mode, op.mode]
    case 'jour':
      return [op.date, op.date.split('-').reverse().join('/')]
    case 'caissier':
      return [op.caissier, op.caissier]
    case 'compte': {
      const v = op.tiers ?? op.compte ?? '(sans compte)'
      return [v, v]
    }
  }
}

const ORDRE_NATURE: Record<string, number> = {
  reglement_client: 1,
  reglement_fournisseur: 2,
  entree: 3,
  sortie: 4,
}

/**
 * Regroupe les opérations selon un axe. Une annulation compte dans le même
 * groupe que l'opération qu'elle annule, en sens inverse : le net du groupe
 * redevient celui d'avant l'opération annulée.
 */
export function recapitulatif(operations: OperationRapport[], axe: AxeRecap): Recapitulatif {
  const groupes = new Map<string, LigneRecap>()
  for (const op of operations) {
    const [cle, libelle] = cleEtLibelle(op, axe)
    const g = groupes.get(cle) ?? { cle, libelle, nombre: 0, entrees: 0, sorties: 0, net: 0 }
    const e = effetSigne(op)
    g.nombre += 1
    if (e >= 0) g.entrees += e
    else g.sorties += -e
    g.net += e
    groupes.set(cle, g)
  }
  const lignes = [...groupes.values()].sort((a, b) => {
    if (axe === 'nature') return (ORDRE_NATURE[a.cle] ?? 9) - (ORDRE_NATURE[b.cle] ?? 9)
    return a.cle.localeCompare(b.cle, 'fr')
  })
  const total = lignes.reduce(
    (t, l) => ({
      nombre: t.nombre + l.nombre,
      entrees: t.entrees + l.entrees,
      sorties: t.sorties + l.sorties,
      net: t.net + l.net,
    }),
    { nombre: 0, entrees: 0, sorties: 0, net: 0 }
  )
  return { axe, lignes, total }
}

/* ------------------------------------------------------------------ */
/* Mise en forme commune PDF / Excel                                   */
/* ------------------------------------------------------------------ */

/** 1272960 → "1 272 960" (espaces simples : compatibles avec toutes les polices PDF) */
export function formatMontant(n: number | null | undefined): string {
  if (n === null || n === undefined) return ''
  const signe = n < 0 ? '-' : ''
  return signe + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

/** "2026-11-30" → "30/11/2026" */
export function formatDate(iso: string): string {
  const [a, m, j] = iso.split('-')
  return `${j}/${m}/${a}`
}

export interface Colonne {
  titre: string
  /** Largeur relative (PDF) et largeur en caractères (Excel) */
  largeur: number
  align?: 'gauche' | 'droite' | 'centre'
  montant?: boolean
}

export type Cellule = string | number | null

export interface BlocTableau {
  /** Titre de section, ex. "CAIS — 30/11/2026" */
  titre?: string
  lignes: Cellule[][]
  /** Lignes en gras sous le tableau (totaux) */
  pied?: Cellule[][]
  /** Notes libres sous la section (théorique, comptage, écart…) */
  notes?: string[]
}

export interface DocumentTabulaire {
  titre: string
  sousTitre: string
  colonnes: Colonne[]
  blocs: BlocTableau[]
  /** Totaux généraux en fin de document */
  resume?: string[]
  paysage?: boolean
}

export const COLONNES_JOURNAL: Colonne[] = [
  { titre: 'N°', largeur: 6, align: 'droite' },
  { titre: 'Date', largeur: 10 },
  { titre: 'Heure', largeur: 6 },
  { titre: 'Nature', largeur: 18 },
  { titre: 'Libellé', largeur: 28 },
  { titre: 'Tiers / compte', largeur: 22 },
  { titre: 'Mode', largeur: 12 },
  { titre: 'Entrée', largeur: 12, align: 'droite', montant: true },
  { titre: 'Sortie', largeur: 12, align: 'droite', montant: true },
  { titre: 'Solde espèces', largeur: 13, align: 'droite', montant: true },
  { titre: 'Statut', largeur: 11 },
]

const LIBELLES_STATUT: Record<string, string> = {
  brouillon: 'Brouillon',
  validee: 'Validée',
  transferee: 'Transférée',
  comptabilisee: 'Comptabilisée',
  ouverte: 'Ouverte',
  cloturee: 'Clôturée',
}

export function documentJournal(j: JournalDeCaisse, entete: { societe: string; periode: string }): DocumentTabulaire {
  return {
    titre: 'Journal de caisse',
    sousTitre: `${entete.societe} — ${entete.periode}`,
    colonnes: COLONNES_JOURNAL,
    paysage: true,
    blocs: j.sections.map((s) => ({
      titre: `${s.caisse} — journée du ${formatDate(s.date)} (${LIBELLES_STATUT[s.statut] ?? s.statut})`,
      lignes: [
        [null, null, null, 'Fond de caisse', null, null, 'Espèces', null, null, s.fond, null],
        ...s.lignes.map((l) => [
          l.numero,
          formatDate(l.date),
          l.heure,
          l.nature,
          l.libelle,
          l.tiersOuCompte,
          l.mode,
          l.entree || null,
          l.sortie || null,
          l.soldeEspeces,
          LIBELLES_STATUT[l.statut] ?? l.statut,
        ]),
      ],
      pied: [[null, null, null, 'Total de la journée', null, null, null, s.totalEntrees, s.totalSorties, s.theoriqueEspeces, null]],
      notes: [
        `Espèces : fond ${formatMontant(s.fond)} + entrées ${formatMontant(s.entreesEspeces)} - sorties ${formatMontant(s.sortiesEspeces)} = théorique ${formatMontant(s.theoriqueEspeces)}`,
        s.compteEspeces === null
          ? 'Comptage : journée non clôturée'
          : `Comptage ${formatMontant(s.compteEspeces)} — écart ${formatMontant(s.ecart ?? 0)}` +
            (s.commentaireEcart ? ` (${s.commentaireEcart})` : ''),
      ],
    })),
    resume: [
      `${j.sections.length} journée(s), ${j.nombreOperations} opération(s)`,
      `Total des entrées : ${formatMontant(j.totalEntrees)} — total des sorties : ${formatMontant(j.totalSorties)}`,
    ],
  }
}

export function documentRecap(r: Recapitulatif, entete: { societe: string; periode: string }): DocumentTabulaire {
  return {
    titre: `Récapitulatif par ${LIBELLES_AXE[r.axe].toLowerCase()}`,
    sousTitre: `${entete.societe} — ${entete.periode}`,
    colonnes: [
      { titre: LIBELLES_AXE[r.axe], largeur: 34 },
      { titre: 'Nombre', largeur: 9, align: 'droite' },
      { titre: 'Entrées', largeur: 15, align: 'droite', montant: true },
      { titre: 'Sorties', largeur: 15, align: 'droite', montant: true },
      { titre: 'Net', largeur: 15, align: 'droite', montant: true },
    ],
    blocs: [
      {
        lignes: r.lignes.map((l) => [l.libelle, l.nombre, l.entrees, l.sorties, l.net]),
        pied: [['Total', r.total.nombre, r.total.entrees, r.total.sorties, r.total.net]],
      },
    ],
  }
}
