/* Types des objets renvoyés par l'API caisse-sage-api */

export type Role = 'caissier' | 'responsable' | 'comptable' | 'admin'
export type Nature = 'reglement_client' | 'reglement_fournisseur' | 'entree' | 'sortie'
export type StatutOperation = 'brouillon' | 'validee' | 'transferee' | 'comptabilisee'
export type StatutJournee = 'ouverte' | 'cloturee' | 'validee'

export interface Caisse {
  id: number
  sageCaNo: number
  intitule: string
  journalCode: string | null
  actif: boolean
}

export interface Utilisateur {
  id: number
  login: string
  nom: string
  role: Role
  caisseId: number | null
  collaborateurId: number | null
  actif: boolean
  derniereConnexion: string | null
  caisse?: Caisse | null
}

export interface Tiers {
  id: number
  sageCtNum: string
  intitule: string
  type: 'client' | 'fournisseur'
  compteCollectif: string | null
  actif: boolean
}

export interface Compte {
  id: number
  sageCgNum: string
  intitule: string
  actif: boolean
}

export interface ModeReglement {
  id: number
  sageIndice: number
  intitule: string
  code: string | null
  especes: boolean
  actif: boolean
}

export interface Collaborateur {
  id: number
  sageCoNo: number
  nom: string
  prenom: string | null
  actif: boolean
}

export interface Operation {
  id: number
  uuid: string
  caisseId: number
  journeeId: number
  numero: number
  nature: Nature
  date: string
  montant: number
  libelle: string
  reference: string | null
  banque: string | null
  tiersId: number | null
  compte: string | null
  modeReglementId: number
  statut: StatutOperation
  annuleId: number | null
  motifAnnulation: string | null
  saisiePar: number
  createdAt: string
  aUnJustificatif: boolean
  /* Étape 5 : ce que Sage a attribué au transfert */
  sageRgNo?: number | null
  sagePiece?: string | null
  sageCbmarq?: number | null
  transfertErreur?: string | null
  tiers?: Tiers | null
  modeReglement?: ModeReglement
  auteur?: Utilisateur
  annulation?: Operation | null
}

export interface Comptage {
  id: number
  type: 'billet' | 'piece'
  valeur: number
  quantite: number
}

export interface Journee {
  id: number
  caisseId: number
  date: string
  statut: StatutJournee
  fondOuverture: number
  ouverteLe: string
  theoriqueEspeces: number | null
  compteEspeces: number | null
  ecart: number | null
  commentaireEcart: string | null
  clotureeLe: string | null
  valideeLe: string | null
  caisse?: Caisse
  ouvreur?: Utilisateur
  clotureur?: Utilisateur | null
  validateur?: Utilisateur | null
  comptages?: Comptage[]
}

export interface Solde {
  fond: number
  entreesEspeces: number
  sortiesEspeces: number
  theoriqueEspeces: number
  autresModes: number
}

export interface EtatCaisse {
  caisse: Caisse
  journee: Journee | null
  solde: Solde | null
  fondRepris: number | null
  derniereJournee: Journee | null
}

export interface Coupure {
  valeur: number
  type: 'billet' | 'piece'
}

export interface Parametres {
  natures: { code: Nature; libelle: string }[]
  coupures: Coupure[]
  comptesAutorises: Record<Nature, string[]>
  justificatifObligatoire: Nature[]
  plafondOperation: number
  justificatif: { taille: string; extensions: string[] }
}

export interface Page<T> {
  meta: { total: number; perPage: number; currentPage: number; lastPage: number }
  data: T[]
}

export interface LigneAudit {
  id: number
  userId: number | null
  action: string
  entite: string
  entiteId: number | null
  avant: Record<string, unknown> | null
  apres: Record<string, unknown> | null
  ip: string | null
  posteId: number | null
  createdAt: string
  user?: Utilisateur | null
  poste?: Poste | null
}

export interface Poste {
  id: number
  identifiant: string
  nom: string | null
  nomMachine: string | null
  derniereIp: string | null
  navigateur: string | null
  autorise: boolean
  premiereVue: string
  derniereVue: string
  libelle: string
  dernierUtilisateur?: Utilisateur | null
  nbActions?: number
  nbOperations?: number
}

export interface Synchro {
  id: number
  statut: 'en_cours' | 'reussi' | 'echec'
  detail: Record<string, { lus: number; crees: number; modifies: number; desactives: number }> | null
  message: string | null
  debut: string
  fin: string | null
}

/* ------------------------------------------------------------------ */
/* Étape 4 — Rapports                                                   */
/* ------------------------------------------------------------------ */

export interface LigneJournal {
  numero: number
  date: string
  heure: string
  nature: string
  libelle: string
  tiersOuCompte: string
  mode: string
  entree: number
  sortie: number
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

export interface JournalCaisse {
  sections: SectionJournal[]
  totalEntrees: number
  totalSorties: number
  nombreOperations: number
}

export type AxeRecap = 'nature' | 'mode' | 'jour' | 'caissier' | 'compte'

export interface Recapitulatif {
  axe: AxeRecap
  lignes: { cle: string; libelle: string; nombre: number; entrees: number; sorties: number; net: number }[]
  total: { nombre: number; entrees: number; sorties: number; net: number }
}

/* ------------------------------------------------------------------ */
/* Étape 5 — Transfert et rapprochement                                 */
/* ------------------------------------------------------------------ */

export interface EtatSage {
  ecritureActive: boolean
  enAttente: number
  montantEnAttente: number
  parametres: { cbCreateur: string; valide: 0 | 1; rgReference: string }
  differencesAttendues: Record<string, string>
}

export interface DetailTransfert {
  operationId: number
  numero: number
  resultat: 'ecrite' | 'rattachee' | 'erreur'
  rgNo?: number
  piece?: string
  cbMarq?: number
  message?: string
}

export interface Transfert {
  id: number
  lancePar: number | null
  statut: 'en_cours' | 'termine' | 'erreurs' | 'echec'
  nbEcrites: number
  nbRattachees: number
  nbErreurs: number
  detail: DetailTransfert[] | null
  message: string | null
  debut: string
  fin: string | null
}

export type EtatRapprochement =
  | 'ok'
  | 'non_comptabilisee'
  | 'absente_sage'
  | 'montant_sage_different'
  | 'ecriture_absente'
  | 'montant_compta_different'
  | 'orpheline_sage'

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
  id: number
  du: string
  au: string
  totalApplication: number
  totalSage: number
  totalComptabilite: number
  equilibre: boolean
  nbComptabilisees: number
  createdAt: string
  detail?: { compte: Record<EtatRapprochement, number>; lignes: LigneRapprochement[] } | null
}
