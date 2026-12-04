/*
| Étape 5 — Tests de comparaison sur la copie Sage.
|
| Procédure (voir README) : saisir la même opération une fois dans Sage, une
| fois dans l'application puis la transférer, et comparer les deux lignes :
|   node ace sage:comparer --reference=<cbMarq Sage> --obtenu=<cbMarq application>
|
| Deuxième contrôle : relire ce qui a été écrit et le comparer à ce que le
| connecteur voulait écrire (détecte un déclencheur Sage qui modifierait la ligne) :
|   node ace sage:comparer --operation=<id>
*/
import Operation from '#models/operation'
import SageConnecteur from '#services/sage/connecteur'
import { contexteCaisse, versOperationATransferer } from '#services/sage/transfert_service'
import { comparerLignes, DIFFERENCES_ATTENDUES, type ResultatComparaison } from '#domain/comparaison'
import { ligneCreglement } from '#domain/sage_creglement'
import sageConfig from '#config/sage'
import { RegleMetierError } from '#domain/types'

/** Colonnes de F_CREGLEMENT qui n'ont pas de sens à comparer entre deux saisies */
const IGNOREES = new Set(['cbHash', 'cbHashDate', 'cbHashOrder', 'cbHashVersion', 'cbProt', 'cbReplication', 'cbFlag'])

/** Ce que Sage peut changer après notre écriture, normalement */
const APRES_ECRITURE: Record<string, string> = {
  RG_Valide: 'validée par la clôture Sage',
  RG_Cloture: 'clôture Sage',
  RG_Compta: 'mise à jour comptable Sage',
  EC_No: 'mise à jour comptable Sage',
  cbEC_No: 'mise à jour comptable Sage',
  cbCreationUser: 'valeur par défaut posée par Sage si non fournie',
}

async function ligneSage(cbMarq: number) {
  const [l] = await SageConnecteur.lireParCbMarq([cbMarq])
  if (!l) throw new RegleMetierError(`Aucune ligne F_CREGLEMENT avec le cbMarq ${cbMarq}.`, 'E_INTROUVABLE')
  return l
}

export default class ComparaisonService {
  /** Compare deux lignes réelles de F_CREGLEMENT (toutes les colonnes) */
  static async deuxLignes(reference: number, obtenu: number): Promise<ResultatComparaison> {
    const [a, b] = await Promise.all([ligneSage(reference), ligneSage(obtenu)])
    const ref = Object.fromEntries(Object.entries(a).filter(([k]) => !IGNOREES.has(k)))
    return comparerLignes(ref, b, DIFFERENCES_ATTENDUES)
  }

  /** Compare la ligne écrite pour une opération à celle que le connecteur a construite */
  static async operation(id: number): Promise<ResultatComparaison> {
    const o = await Operation.query()
      .where('id', id)
      .preload('caisse')
      .preload('tiers')
      .preload('modeReglement')
      .preload('auteur', (a) => a.preload('collaborateur'))
      .firstOrFail()
    if (!o.sageCbmarq || o.sageRgNo === null) {
      throw new RegleMetierError("Cette opération n'a pas encore été transférée.", 'E_ETAT_OPERATION')
    }
    const attendue = ligneCreglement(
      versOperationATransferer(o),
      await contexteCaisse(o),
      { rgNo: o.sageRgNo, piece: o.sagePiece ?? '' },
      sageConfig.ligne
    )
    /* La ligne relue doit être celle écrite, aux étapes Sage suivantes près */
    return comparerLignes(attendue, await ligneSage(o.sageCbmarq), APRES_ECRITURE)
  }
}
