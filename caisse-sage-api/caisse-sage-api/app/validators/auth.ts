import vine from '@vinejs/vine'
import { ROLES } from '#domain/types'

export const loginValidator = vine.compile(
  vine.object({
    login: vine.string().trim().minLength(2).maxLength(50),
    password: vine.string().minLength(1),
  })
)

export const changerMotDePasseValidator = vine.compile(
  vine.object({
    actuel: vine.string(),
    nouveau: vine.string().minLength(8).maxLength(100),
  })
)

export const creerUtilisateurValidator = vine.compile(
  vine.object({
    login: vine
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]+$/)
      .minLength(2)
      .maxLength(50)
      .unique(async (db, value) => !(await db.from('users').where('login', value).first())),
    nom: vine.string().trim().minLength(2).maxLength(120),
    password: vine.string().minLength(8).maxLength(100),
    role: vine.enum(ROLES),
    caisseId: vine.number().positive().optional().nullable(),
    collaborateurId: vine.number().positive().optional().nullable(),
  })
)

export const modifierUtilisateurValidator = vine.compile(
  vine.object({
    nom: vine.string().trim().minLength(2).maxLength(120).optional(),
    password: vine.string().minLength(8).maxLength(100).optional(),
    role: vine.enum(ROLES).optional(),
    caisseId: vine.number().positive().optional().nullable(),
    collaborateurId: vine.number().positive().optional().nullable(),
    actif: vine.boolean().optional(),
  })
)
