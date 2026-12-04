import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import AuditService, { photo } from '#services/audit_service'
import { creerUtilisateurValidator, modifierUtilisateurValidator } from '#validators/auth'

/** Gestion des utilisateurs (administrateur) */
export default class UsersController {
  async index() {
    return User.query().preload('caisse').preload('collaborateur').orderBy('nom')
  }

  async store({ auth, request, response }: HttpContext) {
    const data = await request.validateUsing(creerUtilisateurValidator)
    const user = await db.transaction(async (trx) => {
      const u = await User.create({ ...data, actif: true }, { client: trx })
      await AuditService.log({
        user: auth.user,
        action: 'utilisateur_cree',
        entite: 'user',
        entiteId: u.id,
        apres: photo(u),
        ip: request.ip(),
        trx,
      })
      return u
    })
    return response.created(user)
  }

  async update({ auth, params, request, response }: HttpContext) {
    const data = await request.validateUsing(modifierUtilisateurValidator)
    const moi = auth.getUserOrFail()
    if (Number(params.id) === moi.id && (data.actif === false || (data.role && data.role !== 'admin'))) {
      return response.unprocessableEntity({
        errors: [{ message: 'Vous ne pouvez pas désactiver votre propre compte ni retirer votre rôle administrateur.' }],
      })
    }
    return db.transaction(async (trx) => {
      const u = await User.findOrFail(params.id, { client: trx })
      const avant = photo(u)
      u.merge(data)
      await u.save()
      await AuditService.log({
        user: moi,
        action: 'utilisateur_modifie',
        entite: 'user',
        entiteId: u.id,
        avant,
        apres: photo(u),
        ip: request.ip(),
        trx,
      })
      if (data.actif === false || data.password) {
        /* Compte désactivé ou mot de passe réinitialisé : on coupe ses sessions */
        await trx.from('auth_access_tokens').where('tokenable_id', u.id).delete()
      }
      return u
    })
  }
}
