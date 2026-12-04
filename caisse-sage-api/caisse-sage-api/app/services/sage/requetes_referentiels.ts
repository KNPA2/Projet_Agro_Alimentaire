/*
| Lectures des référentiels dans la COPIE de la base Sage 100c.
|
| Toutes les requêtes Sage sont ici, et seulement ici, pour pouvoir les relire
| et les corriger d'un coup d'œil. Ce sont de simples SELECT : aucune écriture.
|
| Noms de colonnes à vérifier sur votre base avant la première synchronisation,
| avec par exemple : SELECT TOP 1 * FROM F_CAISSE;
|  - F_CAISSE       : CA_No, CA_Intitule, JO_Num, CO_NoCaissier
|  - F_COLLABORATEUR : CO_No, CO_Nom, CO_Prenom, CO_Caissier, CO_Sommeil
|  - F_COMPTET      : CT_Num, CT_Intitule, CT_Type, CG_NumPrinc, CT_Sommeil
|  - F_COMPTEG      : CG_Num, CG_Intitule, CG_Type, CG_Sommeil
|  - F_JOURNAUX     : JO_Num, JO_Intitule, JO_Type, CG_Num, JO_Sommeil
|  - P_REGLEMENT    : cbIndice, R_Intitule, R_Code
|    (N_Reglement dans F_CREGLEMENT = cbIndice de P_REGLEMENT : à confirmer avec
|     le résultat de SELECT * FROM P_REGLEMENT, encore attendu.)
*/
import db from '@adonisjs/lucid/services/db'

const sage = () => db.connection('sage')

export interface CaisseSage {
  CA_No: number
  CA_Intitule: string
  JO_Num: string | null
  CO_NoCaissier: number | null
}

export interface CollaborateurSage {
  CO_No: number
  CO_Nom: string
  CO_Prenom: string | null
  CO_Sommeil: number
}

export interface TiersSage {
  CT_Num: string
  CT_Intitule: string
  CT_Type: number
  CG_NumPrinc: string | null
  CT_Sommeil: number
}

export interface CompteSage {
  CG_Num: string
  CG_Intitule: string
  CG_Sommeil: number
}

export interface JournalSage {
  JO_Num: string
  JO_Intitule: string
  JO_Type: number
  CG_Num: string | null
  JO_Sommeil: number
}

export interface ModeReglementSage {
  cbIndice: number
  R_Intitule: string
  R_Code: string | null
}

export function lireCaisses(): Promise<CaisseSage[]> {
  return sage().from('F_CAISSE').select('CA_No', 'CA_Intitule', 'JO_Num', 'CO_NoCaissier')
}

export function lireCaissiers(): Promise<CollaborateurSage[]> {
  return sage()
    .from('F_COLLABORATEUR')
    .select('CO_No', 'CO_Nom', 'CO_Prenom', 'CO_Sommeil')
    .where('CO_Caissier', 1)
}

/** Clients (CT_Type = 0) et fournisseurs (CT_Type = 1) */
export function lireTiers(): Promise<TiersSage[]> {
  return sage()
    .from('F_COMPTET')
    .select('CT_Num', 'CT_Intitule', 'CT_Type', 'CG_NumPrinc', 'CT_Sommeil')
    .whereIn('CT_Type', [0, 1])
}

/** Comptes de détail seulement (CG_Type = 0) : on ne mouvemente pas un compte de total */
export function lireComptes(): Promise<CompteSage[]> {
  return sage().from('F_COMPTEG').select('CG_Num', 'CG_Intitule', 'CG_Sommeil').where('CG_Type', 0)
}

export function lireJournaux(): Promise<JournalSage[]> {
  return sage().from('F_JOURNAUX').select('JO_Num', 'JO_Intitule', 'JO_Type', 'CG_Num', 'JO_Sommeil')
}

/** Les lignes de P_REGLEMENT sans intitulé sont des emplacements vides */
export function lireModesReglement(): Promise<ModeReglementSage[]> {
  return sage()
    .from('P_REGLEMENT')
    .select('cbIndice', 'R_Intitule', 'R_Code')
    .whereNot('R_Intitule', '')
    .whereNotNull('R_Intitule')
}

/** Test rapide de la connexion (écran Administration > Synchronisation) */
export async function testerConnexion(): Promise<{ ok: boolean; message: string }> {
  try {
    const r = await sage().rawQuery('SELECT DB_NAME() AS base, @@VERSION AS version')
    const ligne = Array.isArray(r) ? r[0] : r
    return { ok: true, message: `Connecté à ${ligne?.base ?? 'la base Sage'}` }
  } catch (e) {
    return { ok: false, message: (e as Error).message }
  }
}
