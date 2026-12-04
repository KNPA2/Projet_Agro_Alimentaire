import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import hash from '@adonisjs/core/services/hash'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import AuditService from '#services/audit_service'
import PosteService from '#services/poste_service'
import { messagePosteRefuse } from '#middleware/auth_middleware'
import { changerMotDePasseValidator, loginValidator } from '#validators/auth'

export default class AuthController {
  /** POST /api/auth/login */
  async login({ request, response, poste }: HttpContext) {
    const { login, password } = await request.validateUsing(loginValidator)

    let user: User
    try {
      user = await User.verifyCredentials(login.toLowerCase(), password)
    } catch {
      await AuditService.log({ action: 'connexion_refusee', entite: 'user', apres: { login }, ip: request.ip() })
      return response.unauthorized({ errors: [{ message: 'Identifiant ou mot de passe incorrect.' }] })
    }
    if (!user.actif) {
      return response.unauthorized({ errors: [{ message: 'Ce compte est désactivé.' }] })
    }
    if (PosteService.estRefuse(poste, user.role)) {
      await AuditService.log({ user, action: 'connexion_poste_refuse', entite: 'user', entiteId: user.id, ip: request.ip() })
      return response.forbidden({ errors: [{ message: messagePosteRefuse(poste), code: 'E_POSTE_NON_AUTORISE' }] })
    }
    await PosteService.noterUtilisateur(poste, user.id)

    const token = await User.accessTokens.create(user)
    user.derniereConnexion = DateTime.now()
    await user.save()
    await AuditService.log({ user, action: 'connexion', entite: 'user', entiteId: user.id, ip: request.ip() })
    await user.load('caisse')

    return { token: token.value!.release(), expiresAt: token.expiresAt, user }
  }

  /** GET /api/auth/me */
  async me({ auth }: HttpContext) {
    const user = auth.getUserOrFail()
    await user.load('caisse')
    return user
  }

  /** GET /api/poste : le poste de travail courant (barre d'état) */
  async poste({ poste }: HttpContext) {
    return poste ?? null
  }

  /** POST /api/auth/logout */
  async logout({ auth, request }: HttpContext) {
    const user = auth.getUserOrFail()
    await User.accessTokens.delete(user, user.currentAccessToken.identifier)
    await AuditService.log({ user, action: 'deconnexion', entite: 'user', entiteId: user.id, ip: request.ip() })
    return { ok: true }
  }

  /** POST /api/auth/mot-de-passe */
  async changerMotDePasse({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { actuel, nouveau } = await request.validateUsing(changerMotDePasseValidator)
    if (!(await hash.verify(user.password, actuel))) {
      return response.unprocessableEntity({ errors: [{ message: 'Mot de passe actuel incorrect.', field: 'actuel' }] })
    }
    await db.transaction(async (trx) => {
      user.useTransaction(trx)
      user.password = nouveau
      await user.save()
      await AuditService.log({ user, action: 'mot_de_passe_change', entite: 'user', entiteId: user.id, ip: request.ip(), trx })
    })
    return { ok: true }
  }
}
