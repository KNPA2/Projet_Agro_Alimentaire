/*
| Vocabulaire métier commun à tout le backend.
| Ce dossier `app/domain` ne dépend pas d'AdonisJS : il contient les règles
| pures, testées seules (tests/unit).
*/

export const ROLES = ['caissier', 'responsable', 'comptable', 'admin'] as const
export type Role = (typeof ROLES)[number]

/** Nature d'une opération de caisse */
export const NATURES = ['reglement_client', 'reglement_fournisseur', 'entree', 'sortie'] as const
export type Nature = (typeof NATURES)[number]

/** +1 : l'argent entre dans la caisse ; -1 : il sort */
export const SENS: Record<Nature, 1 | -1> = {
  reglement_client: 1,
  reglement_fournisseur: -1,
  entree: 1,
  sortie: -1,
}

export const LIBELLES_NATURE: Record<Nature, string> = {
  reglement_client: 'Règlement client',
  reglement_fournisseur: 'Règlement fournisseur',
  entree: 'Entrée de caisse',
  sortie: 'Sortie de caisse',
}

/**
 * Cycle de vie d'une opération (cahier des charges) :
 * brouillon → validée → transférée → comptabilisée.
 * Les deux derniers états seront posés par le connecteur Sage (étape 4).
 */
export const STATUTS_OPERATION = ['brouillon', 'validee', 'transferee', 'comptabilisee'] as const
export type StatutOperation = (typeof STATUTS_OPERATION)[number]

/** Cycle de vie d'une journée de caisse : ouverte → clôturée → validée (verrouillée) */
export const STATUTS_JOURNEE = ['ouverte', 'cloturee', 'validee'] as const
export type StatutJournee = (typeof STATUTS_JOURNEE)[number]

/** Erreur de règle métier : renvoyée au client en HTTP 422 avec son message. */
export class RegleMetierError extends Error {
  constructor(
    message: string,
    public readonly code = 'E_REGLE_METIER',
    public readonly champ?: string
  ) {
    super(message)
    this.name = 'RegleMetierError'
  }
}
