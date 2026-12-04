/*
| Comptage de la caisse en billets et pièces FCFA (zone BCEAO).
*/
import { RegleMetierError } from './types.js'

export type TypeCoupure = 'billet' | 'piece'

export interface Coupure {
  valeur: number
  type: TypeCoupure
}

/** Coupures en circulation, de la plus grande à la plus petite */
export const COUPURES: Coupure[] = [
  { valeur: 10000, type: 'billet' },
  { valeur: 5000, type: 'billet' },
  { valeur: 2000, type: 'billet' },
  { valeur: 1000, type: 'billet' },
  { valeur: 500, type: 'billet' },
  { valeur: 500, type: 'piece' },
  { valeur: 250, type: 'piece' },
  { valeur: 200, type: 'piece' },
  { valeur: 100, type: 'piece' },
  { valeur: 50, type: 'piece' },
  { valeur: 25, type: 'piece' },
  { valeur: 10, type: 'piece' },
  { valeur: 5, type: 'piece' },
]

export interface LigneComptage extends Coupure {
  quantite: number
}

const cle = (c: Coupure) => `${c.type}-${c.valeur}`
const COUPURES_CONNUES = new Set(COUPURES.map(cle))

/**
 * Vérifie les lignes de comptage et renvoie le total compté.
 * Refuse une coupure inconnue, une quantité négative ou non entière,
 * et une coupure saisie deux fois.
 */
export function totalComptage(lignes: LigneComptage[]): number {
  const vues = new Set<string>()
  let total = 0
  for (const l of lignes) {
    const k = cle(l)
    if (!COUPURES_CONNUES.has(k)) {
      throw new RegleMetierError(`Coupure inconnue : ${l.type} de ${l.valeur} FCFA.`, 'E_COUPURE')
    }
    if (vues.has(k)) {
      throw new RegleMetierError(`La coupure ${l.type} de ${l.valeur} FCFA est saisie deux fois.`, 'E_COUPURE')
    }
    vues.add(k)
    if (!Number.isInteger(l.quantite) || l.quantite < 0) {
      throw new RegleMetierError(
        `Quantité invalide pour ${l.type} de ${l.valeur} FCFA : un nombre entier positif est attendu.`,
        'E_COUPURE'
      )
    }
    total += l.valeur * l.quantite
  }
  return total
}
