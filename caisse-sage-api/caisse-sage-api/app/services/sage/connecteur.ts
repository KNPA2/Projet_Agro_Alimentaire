/*
| Étape 5 — Connecteur Sage : écrit une ligne F_CREGLEMENT dans la COPIE Sage
| en reproduisant ce que font les écrans Sage d'après les captures :
|
|   1. verrou de table et numéro interne : SELECT MAX(RG_No)+1 … WITH (UPDLOCK, TABLOCK)
|   2. anti-doublon : une ligne avec le même marqueur existe-t-elle déjà ?
|   3. pièce : P_COLREGLEMENT.CR_Numero01 contient le PROCHAIN numéro (capture du 13/11)
|   4. INSERT de la ligne construite par le domaine (43 colonnes du 09/11)
|   5. compteur de pièce + 1
|   6. après validation de la transaction : CB_Notify pour rafraîchir les postes Sage
|
| Le sceau cbHash n'est PAS calculé : la ligne est écrite avec RG_Valide = 0 et
| c'est la clôture Sage qui la valide et la scelle (S9b_cloture3).
*/
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import sageConfig from '#config/sage'
import {
  COLONNES_F_CREGLEMENT,
  ErreurTransfert,
  empreinte,
  ligneCreglement,
  marqueur as calculerMarqueur,
  pieceSuivante,
  valeurSql,
  type ContexteCaisse,
  type LigneCreglement,
  type OperationATransferer,
  type ParametresTransfert,
} from '#domain/sage_creglement'

export interface ResultatEcriture {
  resultat: 'ecrite' | 'rattachee'
  rgNo: number
  piece: string
  cbMarq: number
  marqueur: string | null
  ligne?: LigneCreglement
}

/** Les résultats de knex/tedious arrivent selon les versions en tableau ou en { recordset } */
function lignes<T>(r: unknown): T[] {
  if (Array.isArray(r)) return r as T[]
  const o = r as { recordset?: T[]; rows?: T[] }
  return o?.recordset ?? o?.rows ?? []
}

export const connexionEcriture = () => db.connection('sage_ecriture')
export const connexionLecture = () => db.connection('sage')

export function verifierEcritureActive() {
  if (!sageConfig.ecritureActive) {
    throw new ErreurTransfert(
      "L'écriture dans Sage est désactivée (SAGE_ECRITURE_ACTIVE=false). Elle s'active après la revue des captures, sur la copie de la base.",
      'E_ECRITURE_INACTIVE'
    )
  }
}

async function ligneExistante(
  trx: TransactionClientContract,
  caisse: ContexteCaisse,
  ligne: LigneCreglement,
  p: ParametresTransfert
) {
  if (p.rgReference === 'marqueur') {
    const r = await trx.rawQuery(
      'SELECT TOP 1 cbMarq, RG_No, RG_Piece FROM F_CREGLEMENT WHERE CA_No = ? AND RG_Reference = ?',
      [caisse.caNo, ligne.RG_Reference]
    )
    return lignes<{ cbMarq: number; RG_No: number; RG_Piece: string }>(r)[0] ?? null
  }
  /* Sans marqueur : on cherche une ligne de même empreinte le même jour */
  const r = await trx.rawQuery(
    `SELECT cbMarq, RG_No, RG_Piece, CA_No, RG_Date, RG_TypeReg, RG_Montant, RG_Libelle, RG_Reference, CT_NumPayeur, CG_Num
       FROM F_CREGLEMENT WHERE CA_No = ? AND RG_Date = ? AND RG_Montant = ?`,
    [caisse.caNo, valeurSql('RG_Date', ligne.RG_Date), ligne.RG_Montant]
  )
  const cible = empreinte(ligne)
  const trouvee = lignes<Record<string, any>>(r).find(
    (x) => empreinte({ ...x, RG_Date: new Date(x.RG_Date).toISOString().slice(0, 10) } as any) === cible
  )
  if (trouvee) {
    throw new ErreurTransfert(
      `Doublon probable : la ligne Sage n°${trouvee.RG_No} a le même montant, le même libellé et la même date.`,
      'E_DOUBLON_PROBABLE'
    )
  }
  return null
}

export default class SageConnecteur {
  constructor(private readonly p: ParametresTransfert = sageConfig.ligne) {}

  /**
   * Écrit une opération. Si la ligne existe déjà (même marqueur), elle est
   * rattachée sans nouvelle écriture : relancer un transfert interrompu est sans danger.
   */
  async ecrire(op: OperationATransferer, caisse: ContexteCaisse): Promise<ResultatEcriture> {
    verifierEcritureActive()
    const p = this.p

    const resultat = await connexionEcriture().transaction(async (trx) => {
      /* 1. Verrou de table + numéro interne, comme Sage */
      const max = await trx.rawQuery(
        'SELECT ISNULL(MAX(RG_No), 0) + 1 AS n FROM F_CREGLEMENT WITH (UPDLOCK, TABLOCK)'
      )
      const rgNo = Number(lignes<{ n: number }>(max)[0].n)

      /* 2. Anti-doublon (la table est verrouillée : personne ne peut écrire entre-temps) */
      const brouillon = ligneCreglement(op, caisse, { rgNo, piece: '' }, p)
      const existante = await ligneExistante(trx, caisse, brouillon, p)
      if (existante) {
        return {
          resultat: 'rattachee' as const,
          rgNo: Number(existante.RG_No),
          piece: String(existante.RG_Piece ?? '').trim(),
          cbMarq: Number(existante.cbMarq),
          marqueur: p.rgReference === 'marqueur' ? String(brouillon.RG_Reference) : null,
        }
      }

      /* 3. Numéro de pièce : CR_Numero01 est le prochain numéro */
      const cpt = await trx.rawQuery(
        'SELECT TOP 1 cbMarq, CR_Numero01 FROM P_COLREGLEMENT WITH (UPDLOCK, ROWLOCK) ORDER BY cbMarq'
      )
      const compteur = lignes<{ cbMarq: number; CR_Numero01: string }>(cpt)[0]
      if (!compteur) throw new ErreurTransfert('P_COLREGLEMENT est vide : impossible de numéroter.', 'E_COMPTEUR')
      const piece = String(compteur.CR_Numero01).trim()

      /* 4. INSERT */
      const ligne = ligneCreglement(op, caisse, { rgNo, piece }, p)
      const cols = COLONNES_F_CREGLEMENT.filter((c) => !(c === 'cbCreationUser' && ligne[c] === null))
      const ins = await trx.rawQuery(
        `SET NOCOUNT ON;
         INSERT INTO F_CREGLEMENT (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')});
         SELECT CAST(SCOPE_IDENTITY() AS int) AS cbMarq;`,
        cols.map((c) => valeurSql(c, ligne[c]))
      )
      const cbMarq = Number(lignes<{ cbMarq: number }>(ins)[0]?.cbMarq)
      if (!cbMarq) throw new ErreurTransfert("Sage n'a pas renvoyé le cbMarq de la ligne écrite.", 'E_INSERT')

      /* 5. Compteur + 1 */
      await trx.rawQuery('UPDATE P_COLREGLEMENT SET CR_Numero01 = ? WHERE cbMarq = ?', [
        pieceSuivante(piece),
        compteur.cbMarq,
      ])

      return {
        resultat: 'ecrite' as const,
        rgNo,
        piece,
        cbMarq,
        marqueur: p.rgReference === 'marqueur' ? String(ligne.RG_Reference) : null,
        ligne,
      }
    })

    /* 6. Prévenir les postes Sage ouverts (hors transaction ; un échec n'annule rien) */
    if (resultat.resultat === 'ecrite' && sageConfig.notifier) {
      try {
        await connexionEcriture().rawQuery("EXEC CB_Notify 'F_CREGLEMENT', 4, 0, ?, NULL", [resultat.cbMarq])
      } catch (e) {
        logger.warn({ err: e, cbMarq: resultat.cbMarq }, 'CB_Notify a échoué (sans conséquence sur la ligne écrite)')
      }
    }
    return resultat
  }

  /* ---------------------------------------------------------------- */
  /* Lectures (connexion en lecture seule)                             */
  /* ---------------------------------------------------------------- */

  /** Lignes F_CREGLEMENT par cbMarq, par paquets de 500 */
  static async lireParCbMarq(cbMarqs: number[]): Promise<Record<string, any>[]> {
    const res: Record<string, any>[] = []
    for (let i = 0; i < cbMarqs.length; i += 500) {
      const paquet = cbMarqs.slice(i, i + 500)
      res.push(...(await connexionLecture().from('F_CREGLEMENT').select('*').whereIn('cbMarq', paquet)))
    }
    return res
  }

  /** Lignes Sage portant un marqueur de l'application sur une période (orphelines éventuelles) */
  static lireMarquees(caNos: number[], du: string, au: string) {
    const q = connexionLecture()
      .from('F_CREGLEMENT')
      .select('cbMarq', 'RG_Reference', 'RG_Montant', 'RG_Compta', 'EC_No')
      .where('RG_Reference', 'like', 'CS%-%')
      .whereBetween('RG_Date', [du.replace(/-/g, ''), au.replace(/-/g, '')])
    if (caNos.length) q.whereIn('CA_No', caNos)
    return q
  }

  /**
   * Écritures comptables liées (F_ECRITUREC). Hypothèse à confirmer par la
   * capture S10 : EC_No de F_CREGLEMENT désigne la ligne de trésorerie.
   */
  static async lireEcritures(ecNos: number[]): Promise<{ EC_No: number; EC_Montant: number }[]> {
    const res: { EC_No: number; EC_Montant: number }[] = []
    for (let i = 0; i < ecNos.length; i += 500) {
      res.push(
        ...(await connexionLecture()
          .from('F_ECRITUREC')
          .select('EC_No', 'EC_Montant')
          .whereIn('EC_No', ecNos.slice(i, i + 500)))
      )
    }
    return res
  }

  /** Marqueur que portera une opération */
  static marqueur = calculerMarqueur
}
