/*
| Règles métier pures de la caisse : saisie d'une opération, calcul du solde
| théorique, clôture et passage d'un état à l'autre d'une journée.
*/
import { RegleMetierError, SENS } from './types.js'
import type { Nature, Role, StatutJournee, StatutOperation } from './types.js'

/* ------------------------------------------------------------------ */
/* Saisie d'une opération                                              */
/* ------------------------------------------------------------------ */

export interface SaisieOperation {
  nature: Nature
  montant: number
  libelle: string
  /** Tiers choisi (règlements). `type` vient de F_COMPTET.CT_Type : 0 client, 1 fournisseur */
  tiers?: { type: 'client' | 'fournisseur'; actif: boolean; compteCollectif: string | null } | null
  /** Compte de contrepartie choisi (entrées et sorties) */
  compte?: { numero: string; actif: boolean } | null
  /** Mode de règlement choisi */
  mode?: { especes: boolean; actif: boolean } | null
  reference?: string | null
  aUnJustificatif: boolean
}

export interface ParametresSaisie {
  comptesAutorises: Record<Nature, string[]>
  justificatifObligatoire: Nature[]
  plafondOperation: number
}

/**
 * Contrôle une opération avant enregistrement.
 * Lève une RegleMetierError à la première règle non respectée.
 */
export function verifierSaisie(s: SaisieOperation, p: ParametresSaisie): void {
  if (!Number.isInteger(s.montant) || s.montant <= 0) {
    throw new RegleMetierError('Le montant doit être un nombre entier de FCFA supérieur à 0.', 'E_MONTANT', 'montant')
  }
  if (p.plafondOperation > 0 && s.montant > p.plafondOperation) {
    throw new RegleMetierError(
      `Le montant dépasse le plafond autorisé (${p.plafondOperation} FCFA).`,
      'E_PLAFOND',
      'montant'
    )
  }
  if (!s.libelle || !s.libelle.trim()) {
    throw new RegleMetierError('Le libellé est obligatoire.', 'E_LIBELLE', 'libelle')
  }
  if (!s.mode) {
    throw new RegleMetierError('Le mode de règlement est obligatoire.', 'E_MODE', 'modeReglementId')
  }
  if (!s.mode.actif) {
    throw new RegleMetierError("Ce mode de règlement n'est plus utilisé.", 'E_MODE', 'modeReglementId')
  }

  if (s.nature === 'reglement_client' || s.nature === 'reglement_fournisseur') {
    const attendu = s.nature === 'reglement_client' ? 'client' : 'fournisseur'
    if (!s.tiers) {
      throw new RegleMetierError(`Le ${attendu} est obligatoire.`, 'E_TIERS', 'tiersId')
    }
    if (s.tiers.type !== attendu) {
      throw new RegleMetierError(`Le tiers choisi n'est pas un ${attendu}.`, 'E_TIERS', 'tiersId')
    }
    if (!s.tiers.actif) {
      throw new RegleMetierError(`Ce ${attendu} est mis en sommeil dans Sage.`, 'E_TIERS', 'tiersId')
    }
    if (s.compte) {
      throw new RegleMetierError(
        'Pour un règlement, le compte vient du tiers : il ne se choisit pas.',
        'E_COMPTE',
        'compte'
      )
    }
  } else {
    if (s.tiers) {
      throw new RegleMetierError("Un mouvement de caisse n'a pas de tiers.", 'E_TIERS', 'tiersId')
    }
    if (!s.compte) {
      throw new RegleMetierError('Le compte de contrepartie est obligatoire.', 'E_COMPTE', 'compte')
    }
    if (!s.compte.actif) {
      throw new RegleMetierError('Ce compte est mis en sommeil dans Sage.', 'E_COMPTE', 'compte')
    }
    if (!compteAutorise(s.compte.numero, s.nature, p.comptesAutorises)) {
      throw new RegleMetierError(
        `Le compte ${s.compte.numero} n'est pas autorisé pour cette nature d'opération.`,
        'E_COMPTE',
        'compte'
      )
    }
    if (!s.mode.especes) {
      throw new RegleMetierError(
        'Un mouvement de caisse se fait en espèces.',
        'E_MODE',
        'modeReglementId'
      )
    }
  }

  if (p.justificatifObligatoire.includes(s.nature) && !s.aUnJustificatif) {
    throw new RegleMetierError(
      'La photo du justificatif est obligatoire pour une dépense.',
      'E_JUSTIFICATIF',
      'justificatif'
    )
  }
}

export function compteAutorise(
  numero: string,
  nature: Nature,
  comptesAutorises: Record<Nature, string[]>
): boolean {
  const prefixes = comptesAutorises[nature]
  return prefixes.some((p) => numero.startsWith(p))
}

/* ------------------------------------------------------------------ */
/* Solde de la journée                                                 */
/* ------------------------------------------------------------------ */

export interface OperationPourSolde {
  nature: Nature
  montant: number
  especes: boolean
  /** Vrai pour l'opération inverse créée par une annulation */
  contrePassation: boolean
}

export interface Solde {
  fond: number
  entreesEspeces: number
  sortiesEspeces: number
  /** Ce qui devrait se trouver dans le tiroir : fond + entrées - sorties, en espèces */
  theoriqueEspeces: number
  /** Total des règlements reçus par d'autres moyens (chèque, virement, mobile money) */
  autresModes: number
}

/** Effet d'une opération sur la caisse, signé (+ entre, - sort) */
export function effet(op: Pick<OperationPourSolde, 'nature' | 'montant' | 'contrePassation'>): number {
  return SENS[op.nature] * op.montant * (op.contrePassation ? -1 : 1)
}

export function calculerSolde(fond: number, operations: OperationPourSolde[]): Solde {
  let entrees = 0
  let sorties = 0
  let autres = 0
  for (const op of operations) {
    const e = effet(op)
    if (op.especes) {
      if (e >= 0) entrees += e
      else sorties += -e
    } else {
      autres += e
    }
  }
  return {
    fond,
    entreesEspeces: entrees,
    sortiesEspeces: sorties,
    theoriqueEspeces: fond + entrees - sorties,
    autresModes: autres,
  }
}

/* ------------------------------------------------------------------ */
/* Clôture                                                             */
/* ------------------------------------------------------------------ */

/**
 * Compare le comptage au théorique. Un écart exige un commentaire.
 * Renvoie l'écart signé (compté - théorique) : négatif = il manque de l'argent.
 */
export function verifierCloture(theorique: number, compte: number, commentaire?: string | null): number {
  const ecart = compte - theorique
  if (ecart !== 0 && !(commentaire && commentaire.trim().length >= 5)) {
    throw new RegleMetierError(
      `Écart de ${ecart} FCFA entre le comptage et le théorique : un commentaire est obligatoire.`,
      'E_ECART_SANS_COMMENTAIRE',
      'commentaire'
    )
  }
  return ecart
}

/* ------------------------------------------------------------------ */
/* Droits et transitions                                               */
/* ------------------------------------------------------------------ */

export type ActionJournee =
  | 'saisir'
  | 'modifier_operation'
  | 'annuler_operation'
  | 'cloturer'
  | 'rouvrir'
  | 'valider'

/** Dans quel état de la journée chaque action est permise */
const ETATS_AUTORISES: Record<ActionJournee, StatutJournee[]> = {
  saisir: ['ouverte'],
  modifier_operation: ['ouverte'],
  annuler_operation: ['ouverte'],
  cloturer: ['ouverte'],
  rouvrir: ['cloturee'],
  valider: ['cloturee'],
}

/** Qui peut faire chaque action */
const ROLES_AUTORISES: Record<ActionJournee, Role[]> = {
  saisir: ['caissier', 'responsable', 'admin'],
  modifier_operation: ['caissier', 'responsable', 'admin'],
  annuler_operation: ['caissier', 'responsable', 'admin'],
  cloturer: ['caissier', 'responsable', 'admin'],
  rouvrir: ['responsable', 'admin'],
  valider: ['responsable', 'admin'],
}

const MESSAGES_ETAT: Record<StatutJournee, string> = {
  ouverte: 'La journée est encore ouverte.',
  cloturee: 'La journée est clôturée.',
  validee: 'La journée est validée et verrouillée.',
}

export function verifierAction(action: ActionJournee, statut: StatutJournee, role: Role): void {
  if (!ROLES_AUTORISES[action].includes(role)) {
    throw new RegleMetierError("Vous n'avez pas le droit de faire cette action.", 'E_DROIT')
  }
  if (!ETATS_AUTORISES[action].includes(statut)) {
    throw new RegleMetierError(MESSAGES_ETAT[statut], 'E_ETAT_JOURNEE')
  }
}

/** Une opération ne se modifie que tant qu'elle est en brouillon */
export function verifierModifiable(statut: StatutOperation, contrePassation: boolean, dejaAnnulee: boolean) {
  if (statut !== 'brouillon') {
    throw new RegleMetierError("L'opération n'est plus en brouillon : elle ne peut plus être modifiée.", 'E_ETAT_OPERATION')
  }
  if (contrePassation) {
    throw new RegleMetierError("Une opération d'annulation ne se modifie pas.", 'E_ETAT_OPERATION')
  }
  if (dejaAnnulee) {
    throw new RegleMetierError('Cette opération a déjà été annulée.', 'E_ETAT_OPERATION')
  }
}

/** Une opération s'annule une seule fois, et jamais une annulation */
export function verifierAnnulable(contrePassation: boolean, dejaAnnulee: boolean) {
  if (contrePassation) {
    throw new RegleMetierError("On n'annule pas une opération d'annulation.", 'E_ETAT_OPERATION')
  }
  if (dejaAnnulee) {
    throw new RegleMetierError('Cette opération a déjà été annulée.', 'E_ETAT_OPERATION')
  }
}
