/*
| Étape 5 — Paramètres du connecteur Sage.
| Chaque valeur renvoie à une fiche de capture (docs/captures-sage.md).
| À relire à la revue avant d'activer l'écriture (SAGE_ECRITURE_ACTIVE=true).
*/
import env from '#start/env'
import type { ParametresTransfert } from '#domain/sage_creglement'

const ligne: ParametresTransfert = {
  /* cbCreateur et cbCreationUser vus dans l'INSERT du 09/11 */
  cbCreateur: env.get('SAGE_CB_CREATEUR') ?? 'COLS',
  cbCreationUser: env.get('SAGE_CB_CREATION_USER') ?? null,

  /*
  | RG_Valide = 0 : la clôture Sage (S9b_cloture3) valide elle-même les règlements
  | non validés et pose leur sceau cbHash. C'est ce qui permet de ne pas
  | calculer le sceau nous-mêmes (formule non publiée).
  */
  valide: 0,

  /* RG_Reference porte le marqueur CS<caisse>-<numéro> : anti-doublon fiable */
  rgReference: 'marqueur',

  /* Annulation : même type de ligne, montant négatif (comme l'écart du contrôle de caisse) */
  contrePassation: 'negatif',
}

export default {
  /** Garde-fou : aucune écriture dans Sage tant que ce n'est pas true */
  ecritureActive: env.get('SAGE_ECRITURE_ACTIVE') ?? false,

  ligne,

  /** Prévenir les postes Sage ouverts (CB_Notify 'F_CREGLEMENT',4,0,cbMarq) après chaque écriture */
  notifier: true,

  /** Nombre d'opérations transférées par lot au plus */
  tailleLot: 500,

  /**
   * Seules les opérations des journées validées par le responsable partent vers Sage
   * (cahier des charges : brouillon → validée → transférée → comptabilisée).
   */
  journeesValideesSeulement: true,
}
