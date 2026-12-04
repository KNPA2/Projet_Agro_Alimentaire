/*
| Étape 5 — Construction d'une ligne F_CREGLEMENT à partir d'une opération de
| l'application, d'après les fiches de capture (docs/captures-sage.md).
|
| Fonction pure : aucune connexion. Le connecteur (app/services/sage/connecteur.ts)
| fournit le numéro RG_No et la pièce, puis écrit la ligne telle quelle.
|
| Valeurs de référence :
|  - mouvement (sortie) du 09/11 : 43 colonnes relevées une à une ;
|  - règlement client par chèque du 13/11 ;
|  - règlement du ticket n°2 (trace_test.xml) ;
|  - écart de contrôle de caisse (S9_controle_caisse.xml).
*/
import type { Nature } from './types.js'

/** Colonnes écrites, dans l'ordre de l'INSERT capturé le 09/11 */
export const COLONNES_F_CREGLEMENT = [
  'RG_No', 'CT_NumPayeur', 'RG_Date', 'RG_Reference', 'RG_Libelle', 'RG_Montant', 'RG_MontantDev',
  'N_Reglement', 'RG_Impute', 'RG_Compta', 'EC_No', 'cbEC_No', 'RG_Type', 'RG_Cours', 'N_Devise',
  'JO_Num', 'CG_NumCont', 'RG_Impaye', 'CG_Num', 'RG_TypeReg', 'RG_Heure', 'RG_Piece', 'CA_No',
  'cbCA_No', 'CO_NoCaissier', 'cbCO_NoCaissier', 'RG_Banque', 'RG_Transfere', 'RG_Cloture',
  'RG_Ticket', 'RG_Souche', 'CT_NumPayeurOrig', 'RG_DateEchCont', 'CG_NumEcart', 'JO_NumEcart',
  'RG_MontantEcart', 'RG_NoBonAchat', 'RG_Valide', 'RG_Anterieur', 'RG_MontantCommission',
  'RG_MontantNet', 'cbCreateur', 'cbCreationUser',
] as const

export type ColonneCreglement = (typeof COLONNES_F_CREGLEMENT)[number]
export type Valeur = string | number | null
export type LigneCreglement = Record<ColonneCreglement, Valeur>

/** Date « vide » de Sage */
export const DATE_VIDE = '1753-01-01'

/** RG_Type : à qui se rapporte la ligne */
export const RG_TYPE: Record<Nature, number> = {
  reglement_client: 0,
  reglement_fournisseur: 1,
  entree: 2,
  sortie: 2,
}

/**
 * RG_TypeReg vus dans les captures : 0 règlement, 2 fond de caisse, 4 sortie,
 * 5 entrée, 6 remise à zéro, 7 écart de contrôle.
 */
export const RG_TYPEREG: Record<Nature, number> = {
  reglement_client: 0,
  reglement_fournisseur: 0,
  entree: 5,
  sortie: 4,
}
export const RG_TYPEREG_ECART = 7

export interface OperationATransferer {
  numero: number
  nature: Nature
  /** En FCFA, toujours positif dans l'application */
  montant: number
  libelle: string
  reference: string | null
  /** AAAA-MM-JJ */
  date: string
  /** HH:mm:ss, heure locale de la saisie */
  heure: string
  contrePassation: boolean
  /** Règlements : le tiers, avec son compte collectif (CG_NumPrinc) */
  tiers: { ctNum: string; compteCollectif: string | null } | null
  /** Mouvements : le compte de contrepartie */
  compte: string | null
  /** cbIndice du mode de règlement dans P_REGLEMENT (3 = espèces sur BIJOU) */
  modeSageIndice: number
}

export interface ContexteCaisse {
  /** F_CAISSE.CA_No */
  caNo: number
  /** F_CAISSE.JO_Num */
  journal: string
  /** F_JOURNAUX.CG_Num du journal de caisse (5310 sur BIJOU) */
  compteTresorerie: string | null
  /** F_CAISSE.CO_NoCaissier */
  caissierNo: number
}

export interface ParametresTransfert {
  cbCreateur: string
  cbCreationUser: string | null
  /**
   * RG_Valide à l'écriture. 0 par défaut : la clôture Sage (S9b_cloture3) passe
   * elle-même à RG_Valide = 1 les règlements non validés et pose leur sceau cbHash.
   */
  valide: 0 | 1
  /**
   * Ce que l'on met dans RG_Reference (17 caractères) :
   *  - 'marqueur'  : l'identifiant de l'opération (anti-doublon fiable) ;
   *  - 'reference' : le n° de chèque saisi, l'anti-doublon se fait alors sur l'empreinte.
   */
  rgReference: 'marqueur' | 'reference'
  /** Annulation : même type de ligne avec un montant négatif (comme l'écart capturé) */
  contrePassation: 'negatif'
}

export const PARAMETRES_PAR_DEFAUT: ParametresTransfert = {
  cbCreateur: 'COLS',
  cbCreationUser: null,
  valide: 0,
  rgReference: 'marqueur',
  contrePassation: 'negatif',
}

export class ErreurTransfert extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'ErreurTransfert'
  }
}

/** Marqueur anti-doublon écrit dans RG_Reference : « CS3-000123 » (17 caractères au plus) */
export function marqueur(caNo: number, numero: number): string {
  const m = `CS${caNo}-${String(numero).padStart(6, '0')}`
  if (m.length > 17) throw new ErreurTransfert(`Marqueur trop long : ${m}`, 'E_MARQUEUR')
  return m
}

/** "15:31:05" → "000153105" (format de RG_Heure relevé le 09/11) */
export function heureSage(hms: string): string {
  const [h, m, s] = hms.split(':')
  return '000' + h.padStart(2, '0') + (m ?? '00').padStart(2, '0') + (s ?? '00').padStart(2, '0')
}

/**
 * Prochaine valeur d'un compteur de pièce Sage : on incrémente la partie
 * numérique finale en gardant sa largeur. "7" → "8", "RG00099" → "RG00100".
 */
export function pieceSuivante(piece: string): string {
  const m = /^(.*?)(\d+)$/.exec(piece.trim())
  if (!m) throw new ErreurTransfert(`Compteur de pièce illisible : « ${piece} »`, 'E_COMPTEUR')
  const [, prefixe, chiffres] = m
  const n = (BigInt(chiffres) + 1n).toString()
  return prefixe + n.padStart(chiffres.length, '0')
}

const tronquer = (s: string | null | undefined, n: number) => (s ?? '').slice(0, n)

/**
 * Construit la ligne à insérer. `rgNo` et `piece` viennent de Sage (MAX+1 et
 * P_COLREGLEMENT.CR_Numero01) au moment de l'écriture.
 */
export function ligneCreglement(
  op: OperationATransferer,
  caisse: ContexteCaisse,
  numeros: { rgNo: number; piece: string },
  p: ParametresTransfert = PARAMETRES_PAR_DEFAUT
): LigneCreglement {
  const reglement = op.nature === 'reglement_client' || op.nature === 'reglement_fournisseur'

  let cgNum: string | null
  let ctNum: string | null = null
  if (reglement) {
    if (!op.tiers) throw new ErreurTransfert(`Opération ${op.numero} : règlement sans tiers.`, 'E_TIERS')
    if (!op.tiers.compteCollectif) {
      throw new ErreurTransfert(
        `Opération ${op.numero} : le tiers ${op.tiers.ctNum} n'a pas de compte collectif dans Sage.`,
        'E_COMPTE'
      )
    }
    ctNum = op.tiers.ctNum
    cgNum = op.tiers.compteCollectif
  } else {
    if (!op.compte) throw new ErreurTransfert(`Opération ${op.numero} : mouvement sans compte.`, 'E_COMPTE')
    if (!caisse.compteTresorerie) {
      throw new ErreurTransfert(
        `Le journal ${caisse.journal} n'a pas de compte de trésorerie dans Sage.`,
        'E_JOURNAL'
      )
    }
    cgNum = op.compte
  }

  const montant = op.contrePassation ? -op.montant : op.montant
  const reference = p.rgReference === 'marqueur' ? marqueur(caisse.caNo, op.numero) : tronquer(op.reference, 17)

  return {
    RG_No: numeros.rgNo,
    CT_NumPayeur: ctNum,
    RG_Date: op.date,
    RG_Reference: reference,
    RG_Libelle: tronquer(op.libelle, 35),
    RG_Montant: montant,
    RG_MontantDev: 0,
    N_Reglement: op.modeSageIndice,
    RG_Impute: 0,
    RG_Compta: 0,
    EC_No: 0,
    cbEC_No: null,
    RG_Type: RG_TYPE[op.nature],
    RG_Cours: 0,
    N_Devise: 0,
    JO_Num: caisse.journal,
    /* Mouvement : compte de trésorerie du journal (5310). Règlement : NULL (trace_test). */
    CG_NumCont: reglement ? null : caisse.compteTresorerie,
    RG_Impaye: DATE_VIDE,
    CG_Num: cgNum,
    RG_TypeReg: RG_TYPEREG[op.nature],
    RG_Heure: heureSage(op.heure),
    RG_Piece: numeros.piece,
    CA_No: caisse.caNo,
    cbCA_No: caisse.caNo,
    CO_NoCaissier: caisse.caissierNo,
    cbCO_NoCaissier: caisse.caissierNo,
    RG_Banque: 0,
    RG_Transfere: 0,
    RG_Cloture: 0,
    RG_Ticket: 1,
    RG_Souche: 0,
    CT_NumPayeurOrig: ctNum,
    /* Mouvement : date vide (09/11). Règlement : date du règlement (trace_test). */
    RG_DateEchCont: reglement ? op.date : DATE_VIDE,
    CG_NumEcart: null,
    JO_NumEcart: null,
    RG_MontantEcart: 0,
    RG_NoBonAchat: 0,
    RG_Valide: p.valide,
    RG_Anterieur: 0,
    RG_MontantCommission: 0,
    RG_MontantNet: 0,
    cbCreateur: p.cbCreateur,
    cbCreationUser: p.cbCreationUser,
  }
}

/**
 * Empreinte d'une ligne : sert à repérer un doublon quand RG_Reference ne
 * porte pas le marqueur (paramètre rgReference = 'reference').
 */
export function empreinte(l: Pick<LigneCreglement, 'CA_No' | 'RG_Date' | 'RG_TypeReg' | 'RG_Montant' | 'RG_Libelle' | 'RG_Reference' | 'CT_NumPayeur' | 'CG_Num'>): string {
  return [l.CA_No, l.RG_Date, l.RG_TypeReg, l.RG_Montant, l.RG_Libelle, l.RG_Reference, l.CT_NumPayeur, l.CG_Num]
    .map((v) => (v === null ? '' : String(v).trim()))
    .join('|')
}

/** Valeur prête pour SQL Server : dates en AAAAMMJJ (lu pareil quelle que soit la langue de la session) */
export function valeurSql(colonne: ColonneCreglement, v: Valeur): Valeur {
  if (v !== null && (colonne === 'RG_Date' || colonne === 'RG_Impaye' || colonne === 'RG_DateEchCont')) {
    return String(v).replace(/-/g, '')
  }
  return v
}
