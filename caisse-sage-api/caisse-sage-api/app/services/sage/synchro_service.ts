/*
| Synchronisation des référentiels : copie de Sage vers PostgreSQL.
| Lancée par l'administrateur (écran Synchronisation) ou par `node ace sage:sync`
| (à planifier, par exemple chaque matin avant l'ouverture des caisses).
*/
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import SyncRun, { type CompteRenduReferentiel } from '#models/sync_run'
import type User from '#models/user'
import AuditService from '#services/audit_service'
import * as sage from '#services/sage/requetes_referentiels'
import { planifierSynchro, ressembleAEspeces, texte, texteOuNull } from '#domain/synchro'

interface Referentiel<L, T extends Record<string, unknown>> {
  nom: string
  table: string
  colonneCle: string
  lire: () => Promise<L[]>
  convertir: (l: L) => T
  /** Valeurs ajoutées seulement à la création (jamais écrasées ensuite) */
  aLaCreation?: (t: T) => Record<string, unknown>
}

const REFERENTIELS: Referentiel<any, any>[] = [
  {
    nom: 'caisses',
    table: 'caisses',
    colonneCle: 'sage_ca_no',
    lire: sage.lireCaisses,
    convertir: (l: sage.CaisseSage) => ({
      sage_ca_no: Number(l.CA_No),
      intitule: texte(l.CA_Intitule),
      journal_code: texteOuNull(l.JO_Num),
      sage_caissier_no: l.CO_NoCaissier ? Number(l.CO_NoCaissier) : null,
      actif: true,
    }),
  },
  {
    nom: 'caissiers',
    table: 'collaborateurs',
    colonneCle: 'sage_co_no',
    lire: sage.lireCaissiers,
    convertir: (l: sage.CollaborateurSage) => ({
      sage_co_no: Number(l.CO_No),
      nom: texte(l.CO_Nom),
      prenom: texteOuNull(l.CO_Prenom),
      actif: Number(l.CO_Sommeil) === 0,
    }),
  },
  {
    nom: 'tiers',
    table: 'tiers',
    colonneCle: 'sage_ct_num',
    lire: sage.lireTiers,
    convertir: (l: sage.TiersSage) => ({
      sage_ct_num: texte(l.CT_Num),
      intitule: texte(l.CT_Intitule),
      type: Number(l.CT_Type) === 0 ? 'client' : 'fournisseur',
      compte_collectif: texteOuNull(l.CG_NumPrinc),
      actif: Number(l.CT_Sommeil) === 0,
    }),
  },
  {
    nom: 'comptes',
    table: 'comptes',
    colonneCle: 'sage_cg_num',
    lire: sage.lireComptes,
    convertir: (l: sage.CompteSage) => ({
      sage_cg_num: texte(l.CG_Num),
      intitule: texte(l.CG_Intitule),
      actif: Number(l.CG_Sommeil) === 0,
    }),
  },
  {
    nom: 'journaux',
    table: 'journaux',
    colonneCle: 'sage_jo_num',
    lire: sage.lireJournaux,
    convertir: (l: sage.JournalSage) => ({
      sage_jo_num: texte(l.JO_Num),
      intitule: texte(l.JO_Intitule),
      type: Number(l.JO_Type),
      compte_tresorerie: texteOuNull(l.CG_Num),
      actif: Number(l.JO_Sommeil) === 0,
    }),
  },
  {
    nom: 'modes_reglement',
    table: 'modes_reglement',
    colonneCle: 'sage_indice',
    lire: sage.lireModesReglement,
    convertir: (l: sage.ModeReglementSage) => ({
      sage_indice: Number(l.cbIndice),
      intitule: texte(l.R_Intitule),
      code: texteOuNull(l.R_Code),
      actif: true,
    }),
    aLaCreation: (t) => ({ especes: ressembleAEspeces(String(t.intitule)) }),
  },
]

export default class SynchroService {
  /** Lance une synchronisation complète. Un échec annule tout (rien n'est à moitié copié). */
  static async lancer(user?: User | null): Promise<SyncRun> {
    const run = await SyncRun.create({ lancePar: user?.id ?? null, statut: 'en_cours', debut: DateTime.now() })

    try {
      /* 1. Lecture de Sage, hors transaction PostgreSQL */
      const lus = new Map<string, Record<string, unknown>[]>()
      for (const r of REFERENTIELS) {
        lus.set(r.nom, (await r.lire()).map(r.convertir))
      }

      /* 2. Écriture dans PostgreSQL, en une seule transaction */
      const detail: Record<string, CompteRenduReferentiel> = {}
      await db.transaction(async (trx) => {
        for (const r of REFERENTIELS) {
          detail[r.nom] = await appliquer(trx, r, lus.get(r.nom)!)
        }
        await AuditService.log({
          user,
          action: 'synchro_referentiels',
          entite: 'sync_run',
          entiteId: run.id,
          apres: detail as unknown as Record<string, unknown>,
          trx,
        })
      })

      run.merge({ statut: 'reussi', detail, fin: DateTime.now(), message: null })
    } catch (e) {
      run.merge({ statut: 'echec', fin: DateTime.now(), message: (e as Error).message })
    }
    await run.save()
    return run
  }
}

async function appliquer(
  trx: TransactionClientContract,
  r: Referentiel<any, any>,
  lignes: Record<string, unknown>[]
): Promise<CompteRenduReferentiel> {
  const maintenant = DateTime.now().toSQL()
  const colonnes = Object.keys(lignes[0] ?? {})

  const actuels = await trx.from(r.table).select('id', ...(colonnes.length ? colonnes : [r.colonneCle, 'actif']))
  const existants = new Map<string, { id: number; valeurs: Record<string, unknown> }>(
    actuels.map((a: any) => {
      const { id, ...valeurs } = a
      return [String(a[r.colonneCle]), { id: Number(id), valeurs }] as const
    })
  )

  /* Garde-fou : une lecture vide alors qu'on avait des données ressemble à une erreur
     de connexion ou de base, pas à une vraie suppression. On arrête tout. */
  if (lignes.length === 0 && existants.size > 0) {
    throw new Error(
      `Sage n'a renvoyé aucune ligne pour « ${r.nom} » alors que l'application en a ${existants.size}. ` +
        'Synchronisation arrêtée : vérifiez la base Sage configurée.'
    )
  }

  const plan = planifierSynchro(existants, lignes, (l) => String(l[r.colonneCle]))

  for (const l of plan.aCreer) {
    await trx.table(r.table).insert({
      ...l,
      ...(r.aLaCreation ? r.aLaCreation(l) : {}),
      synced_at: maintenant,
      created_at: maintenant,
      updated_at: maintenant,
    })
  }
  for (const m of plan.aModifier) {
    await trx.from(r.table).where('id', m.id).update({ ...m.valeurs, synced_at: maintenant, updated_at: maintenant })
  }
  if (plan.aDesactiver.length) {
    await trx.from(r.table).whereIn('id', plan.aDesactiver).update({ actif: false, updated_at: maintenant })
  }
  /* Les lignes inchangées sont marquées « vues » à cette synchro */
  await trx.from(r.table).whereNotIn('id', plan.aDesactiver).update({ synced_at: maintenant })

  return {
    lus: lignes.length,
    crees: plan.aCreer.length,
    modifies: plan.aModifier.length,
    desactives: plan.aDesactiver.length,
  }
}
