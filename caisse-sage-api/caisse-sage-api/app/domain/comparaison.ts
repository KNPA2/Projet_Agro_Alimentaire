/*
| Étape 5 — Tests de comparaison et de numérotation.
|
| Comparaison : on saisit la même opération dans Sage et dans l'application, on
| relit les deux lignes F_CREGLEMENT et on les compare colonne par colonne.
| Fin d'étape : « toutes les comparaisons sont identiques, hors différences
| attendues ». Les différences attendues sont listées ici, avec leur raison.
*/

export type ValeurLigne = string | number | boolean | null | undefined
export type Ligne = Record<string, ValeurLigne>

/** Colonnes qui diffèrent forcément entre deux saisies, et pourquoi */
export const DIFFERENCES_ATTENDUES: Record<string, string> = {
  cbMarq: 'identifiant technique attribué par SQL Server',
  RG_No: 'numéro interne attribué au moment de l’écriture (MAX + 1)',
  RG_Piece: 'numéro de pièce attribué au moment de l’écriture (compteur P_COLREGLEMENT)',
  RG_Heure: 'heure de saisie',
  RG_Reference: 'porte le marqueur anti-doublon de l’application (CS<caisse>-<numéro>)',
  RG_Valide: 'l’application écrit 0 et laisse la clôture Sage valider et sceller',
  cbCreationUser: 'utilisateur Sage de la session (GUID)',
  cbCreation: 'date technique de création',
  cbModification: 'date technique de modification',
  cbReplication: 'compteur technique de réplication',
  cbFlag: 'drapeau technique',
  cbHash: 'sceau calculé par Sage (formule non publiée)',
  cbHashDate: 'date du sceau',
  cbHashOrder: 'ordre global des sceaux',
  cbHashVersion: 'version du sceau',
  cbProt: 'protection technique',
}

export interface Difference {
  colonne: string
  reference: ValeurLigne
  obtenu: ValeurLigne
  /** Vrai si la différence fait partie de la liste attendue */
  attendue: boolean
  raison?: string
}

export interface ResultatComparaison {
  identique: boolean
  differences: Difference[]
  /** Colonnes comparées (présentes dans la référence) */
  colonnes: number
}

/** Normalise une valeur lue de SQL Server ou d'une capture pour la comparer */
export function normaliser(v: ValeurLigne): string | number | null {
  if (v === undefined || v === null) return null
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'number') return Math.round(v * 1e6) / 1e6
  const s = String(v).trim()
  /* dates : "2026-11-30T00:00:00.000Z", "2026-11-30 00:00:00", "20261130" → "2026-11-30" */
  const d = /^(\d{4})-?(\d{2})-?(\d{2})(?:[T ]00:00:00(?:\.0+)?Z?)?$/.exec(s)
  if (d) return `${d[1]}-${d[2]}-${d[3]}`
  /* GUID : sans accolades, en majuscules */
  if (/^\{?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}?$/i.test(s)) {
    return s.replace(/[{}]/g, '').toUpperCase()
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s)
  return s
}

/**
 * Compare la ligne obtenue à une ligne de référence. Seules les colonnes de la
 * référence sont comparées (une capture ne relève pas toujours toutes les colonnes).
 */
export function comparerLignes(
  reference: Ligne,
  obtenu: Ligne,
  attendues: Record<string, string> = DIFFERENCES_ATTENDUES
): ResultatComparaison {
  const differences: Difference[] = []
  const colonnes = Object.keys(reference)
  for (const c of colonnes) {
    const a = normaliser(reference[c])
    const b = normaliser(obtenu[c])
    if (a !== b) {
      differences.push({ colonne: c, reference: reference[c], obtenu: obtenu[c], attendue: c in attendues, raison: attendues[c] })
    }
  }
  return { identique: differences.every((d) => d.attendue), differences, colonnes: colonnes.length }
}

/* ------------------------------------------------------------------ */
/* Numérotation                                                         */
/* ------------------------------------------------------------------ */

export interface ResultatNumerotation {
  ok: boolean
  nombre: number
  doublonsRgNo: number[]
  doublonsPiece: string[]
  /** Trous dans la suite des RG_No écrits pendant le test */
  trousRgNo: number[]
  /** Trous dans la suite des pièces (partie numérique) */
  trousPiece: number[]
}

function doublons<T>(liste: T[]): T[] {
  const vus = new Set<T>()
  const d = new Set<T>()
  for (const x of liste) (vus.has(x) ? d : vus).add(x)
  return [...d]
}

function trous(nombres: number[]): number[] {
  const tries = [...new Set(nombres)].sort((a, b) => a - b)
  const t: number[] = []
  for (let i = 1; i < tries.length; i++) for (let n = tries[i - 1] + 1; n < tries[i]; n++) t.push(n)
  return t
}

/**
 * Vérifie les numéros attribués pendant un test en concurrence : aucun doublon
 * de RG_No ni de pièce, et des suites continues.
 */
export function verifierNumerotation(lignes: { rgNo: number; piece: string }[]): ResultatNumerotation {
  const rg = lignes.map((l) => l.rgNo)
  const pieces = lignes.map((l) => l.piece.trim())
  const numerosPiece = pieces.map((p) => Number(/(\d+)$/.exec(p)?.[1] ?? NaN)).filter((n) => !Number.isNaN(n))
  const r: ResultatNumerotation = {
    ok: false,
    nombre: lignes.length,
    doublonsRgNo: doublons(rg),
    doublonsPiece: doublons(pieces),
    trousRgNo: trous(rg),
    trousPiece: trous(numerosPiece),
  }
  r.ok = !r.doublonsRgNo.length && !r.doublonsPiece.length && !r.trousRgNo.length && !r.trousPiece.length
  return r
}
