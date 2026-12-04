import vine from '@vinejs/vine'
import { NATURES, STATUTS_JOURNEE, STATUTS_OPERATION } from '#domain/types'
import { AXES_RECAP } from '#domain/rapports'

/* Les champs arrivent en multipart (à cause de la photo) : vine.number() accepte "15000". */
export const operationValidator = vine.compile(
  vine.object({
    caisseId: vine.number().positive().withoutDecimals(),
    nature: vine.enum(NATURES),
    montant: vine.number().positive().withoutDecimals().max(999_999_999),
    /* RG_Libelle de F_CREGLEMENT fait 35 caractères */
    libelle: vine.string().trim().minLength(1).maxLength(35),
    reference: vine.string().trim().maxLength(17).optional().nullable(),
    banque: vine.string().trim().maxLength(35).optional().nullable(),
    tiersId: vine.number().positive().withoutDecimals().optional().nullable(),
    compte: vine.string().trim().maxLength(13).optional().nullable(),
    modeReglementId: vine.number().positive().withoutDecimals(),
  })
)

export const annulationValidator = vine.compile(
  vine.object({
    motif: vine.string().trim().minLength(5).maxLength(500),
  })
)

export const ouvertureValidator = vine.compile(
  vine.object({
    caisseId: vine.number().positive().withoutDecimals(),
    /* Seulement à la toute première ouverture d'une caisse */
    fond: vine.number().min(0).withoutDecimals().optional().nullable(),
  })
)

export const clotureValidator = vine.compile(
  vine.object({
    comptage: vine
      .array(
        vine.object({
          type: vine.enum(['billet', 'piece'] as const),
          valeur: vine.number().positive().withoutDecimals(),
          quantite: vine.number().min(0).withoutDecimals(),
        })
      )
      .minLength(1),
    commentaire: vine.string().trim().maxLength(1000).optional().nullable(),
  })
)

export const rouvertureValidator = vine.compile(
  vine.object({
    motif: vine.string().trim().minLength(5).maxLength(500),
  })
)

export const listeJourneesValidator = vine.compile(
  vine.object({
    caisseId: vine.number().positive().optional(),
    statut: vine.enum(STATUTS_JOURNEE).optional(),
    du: vine.date({ formats: ['YYYY-MM-DD'] }).optional(),
    au: vine.date({ formats: ['YYYY-MM-DD'] }).optional(),
    page: vine.number().positive().optional(),
  })
)

export const listeOperationsValidator = vine.compile(
  vine.object({
    journeeId: vine.number().positive().optional(),
    caisseId: vine.number().positive().optional(),
    nature: vine.enum(NATURES).optional(),
    /* Plusieurs natures séparées par des virgules, ex. « entree,sortie » */
    natures: vine
      .string()
      .regex(new RegExp(`^(${NATURES.join('|')})(,(${NATURES.join('|')}))*$`))
      .optional(),
    statut: vine.enum(STATUTS_OPERATION).optional(),
    du: vine.date({ formats: ['YYYY-MM-DD'] }).optional(),
    au: vine.date({ formats: ['YYYY-MM-DD'] }).optional(),
    recherche: vine.string().trim().maxLength(60).optional(),
    page: vine.number().positive().optional(),
  })
)

export const modeReglementValidator = vine.compile(
  vine.object({
    especes: vine.boolean(),
  })
)

export const listeAuditValidator = vine.compile(
  vine.object({
    entite: vine.string().trim().maxLength(40).optional(),
    entiteId: vine.number().positive().optional(),
    userId: vine.number().positive().optional(),
    posteId: vine.number().positive().optional(),
    action: vine.string().trim().maxLength(60).optional(),
    du: vine.date({ formats: ['YYYY-MM-DD'] }).optional(),
    au: vine.date({ formats: ['YYYY-MM-DD'] }).optional(),
    page: vine.number().positive().optional(),
  })
)

/* Étape 4 — rapports : période obligatoire, 366 jours au plus (contrôlé dans le contrôleur) */
export const rapportValidator = vine.compile(
  vine.object({
    caisseId: vine.number().positive().optional(),
    du: vine.date({ formats: ['YYYY-MM-DD'] }),
    au: vine.date({ formats: ['YYYY-MM-DD'] }).afterOrSameAs('du'),
    axe: vine.enum(AXES_RECAP).optional(),
    format: vine.enum(['json', 'pdf', 'xlsx'] as const).optional(),
  })
)

/* Étape 5 — transfert vers Sage */
export const transfertValidator = vine.compile(
  vine.object({
    caisseId: vine.number().positive().optional(),
    du: vine.date({ formats: ['YYYY-MM-DD'] }).optional(),
    au: vine.date({ formats: ['YYYY-MM-DD'] }).optional(),
    operationIds: vine.array(vine.number().positive()).maxLength(500).optional(),
  })
)

export const rapprochementValidator = vine.compile(
  vine.object({
    caisseId: vine.number().positive().optional(),
    du: vine.date({ formats: ['YYYY-MM-DD'] }),
    au: vine.date({ formats: ['YYYY-MM-DD'] }).afterOrSameAs('du'),
  })
)

export const comparaisonValidator = vine.compile(
  vine.object({
    reference: vine.number().positive().optional(),
    obtenu: vine.number().positive().optional(),
    operation: vine.number().positive().optional(),
  })
)

/* Postes de travail (administrateur) */
export const posteValidator = vine.compile(
  vine.object({
    nom: vine.string().trim().maxLength(60).optional().nullable(),
    autorise: vine.boolean().optional(),
  })
)
