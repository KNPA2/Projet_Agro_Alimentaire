/*
| Étape 5 — Test de numérotation en concurrence, sur la COPIE Sage uniquement.
|
| Écrit N lignes de test en parallèle (plusieurs connexions SQL à la fois) par
| le même chemin que le transfert, puis relit ce qui a été écrit et vérifie :
| aucun RG_No ni RG_Piece en double, aucun trou dans les suites.
| Les lignes de test portent la référence TN<essai>-<n> et le libellé
| « TEST NUMEROTATION », et peuvent être supprimées à la fin (--nettoyer).
| Le compteur P_COLREGLEMENT n'est pas remis en arrière : c'est une copie.
*/
import { DateTime } from 'luxon'
import caisseConfig from '#config/caisse'
import sageConfig from '#config/sage'
import SageConnecteur, { connexionEcriture } from '#services/sage/connecteur'
import { verifierNumerotation, type ResultatNumerotation } from '#domain/comparaison'
import type { ContexteCaisse, OperationATransferer } from '#domain/sage_creglement'

export interface OptionsTest {
  nombre: number
  caisse: ContexteCaisse
  compte: string
  modeSageIndice: number
  nettoyer: boolean
}

export interface ResultatTest extends ResultatNumerotation {
  essai: string
  erreurs: string[]
  dureeMs: number
  lignes: { rgNo: number; piece: string; cbMarq: number }[]
  nettoyees: number
}

export default class TestNumerotationService {
  static async lancer(o: OptionsTest): Promise<ResultatTest> {
    const essai = DateTime.now().toFormat('HHmmss')
    const connecteur = new SageConnecteur({ ...sageConfig.ligne, rgReference: 'reference' })
    const maintenant = DateTime.now().setZone(caisseConfig.fuseau)
    const debut = Date.now()

    const ops: OperationATransferer[] = Array.from({ length: o.nombre }, (_, i) => ({
      numero: i + 1,
      nature: 'entree',
      montant: 1,
      libelle: 'TEST NUMEROTATION',
      reference: `TN${essai}-${i + 1}`,
      date: maintenant.toISODate()!,
      heure: maintenant.toFormat('HH:mm:ss'),
      contrePassation: false,
      tiers: null,
      compte: o.compte,
      modeSageIndice: o.modeSageIndice,
    }))

    /* Toutes les écritures partent en même temps */
    const resultats = await Promise.allSettled(ops.map((op) => connecteur.ecrire(op, o.caisse)))
    const erreurs = resultats
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map((r) => String(r.reason?.message ?? r.reason))

    /* On relit ce qui est réellement en base */
    const relues: any[] = await connexionEcriture()
      .from('F_CREGLEMENT')
      .select('cbMarq', 'RG_No', 'RG_Piece')
      .where('RG_Reference', 'like', `TN${essai}-%`)
      .orderBy('RG_No')
    const lignes = relues.map((l) => ({ rgNo: Number(l.RG_No), piece: String(l.RG_Piece).trim(), cbMarq: Number(l.cbMarq) }))
    const verif = verifierNumerotation(lignes)

    let nettoyees = 0
    if (o.nettoyer && lignes.length) {
      nettoyees = await connexionEcriture()
        .from('F_CREGLEMENT')
        .where('RG_Reference', 'like', `TN${essai}-%`)
        .where('RG_Libelle', 'TEST NUMEROTATION')
        .delete()
    }

    return {
      ...verif,
      ok: verif.ok && !erreurs.length && lignes.length === o.nombre,
      essai,
      erreurs,
      dureeMs: Date.now() - debut,
      lignes,
      nettoyees: Number(nettoyees),
    }
  }
}
