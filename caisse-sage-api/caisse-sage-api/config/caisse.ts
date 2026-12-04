/*
| Paramètres métier de la caisse.
| À relire avec le responsable comptable : ce sont des valeurs de départ.
*/
import env from '#start/env'
import type { Nature } from '#domain/types'

export default {
  /* Fuseau horaire de la date d'une journée de caisse */
  fuseau: 'Africa/Abidjan',

  /*
  | Comptes de contrepartie autorisés par nature d'opération (préfixes de CG_Num).
  | « Le compte de contrepartie est limité à la nature choisie » (cahier des charges).
  | - Règlements client / fournisseur : le compte vient du tiers (compte collectif),
  |   il n'est pas choisi par le caissier.
  | - Entrées et sorties : à ajuster. Les captures du 9 et du 12 novembre utilisaient
  |   21810 et 21310 ; une dépense réelle va en classe 6.
  */
  comptesAutorises: {
    reglement_client: [],
    reglement_fournisseur: [],
    entree: ['1', '2', '4', '5', '7'],
    sortie: ['2', '4', '5', '6'],
  } satisfies Record<Nature, string[]>,

  /* Justificatif (photo) obligatoire pour ces natures */
  justificatifObligatoire: ['sortie'] as Nature[],

  /* Montant maximal d'une opération sans validation du responsable (FCFA). 0 = pas de limite. */
  plafondOperation: 0,

  /* Taille max et formats acceptés pour un justificatif */
  justificatif: {
    taille: '5mb',
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
  },

  /*
  | Postes de travail. Chaque action est toujours tracée avec son poste.
  | Option POSTES_APPROBATION=true : un ordinateur qui se connecte pour la première
  | fois est bloqué jusqu'à ce que l'administrateur l'autorise (écran Postes de travail).
  | L'administrateur, lui, peut toujours se connecter.
  */
  postes: {
    approbationObligatoire: env.get('POSTES_APPROBATION') ?? false,
  },
}
