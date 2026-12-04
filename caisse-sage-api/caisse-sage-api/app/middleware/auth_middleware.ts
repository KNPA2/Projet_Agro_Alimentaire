import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import PosteService from '#services/poste_service'
import type Poste from '#models/poste'

export function messagePosteRefuse(poste: Poste | null) {
  return poste
    ? `Ce poste (${poste.libelle}) n'est pas autorisé. Demandez à l'administrateur de l'autoriser dans Administration > Postes de travail.`
    : "Ce poste n'est pas reconnu. Ouvrez l'application depuis le navigateur du poste de caisse."
}

/** Refuse la requête (401) si le jeton est absent ou invalide, ou si le compte est désactivé. */
export default class AuthMiddleware {
  async handle(
    ctx: HttpContext,
    next: NextFn,
    options: { guards?: (keyof Authenticators)[] } = {}
  ) {
    const user = await ctx.auth.authenticateUsing(options.guards)
    if (!user.actif) {
      return ctx.response.unauthorized({ errors: [{ message: 'Ce compte est désactivé.' }] })
    }
    if (PosteService.estRefuse(ctx.poste, user.role)) {
      return ctx.response.forbidden({ errors: [{ message: messagePosteRefuse(ctx.poste), code: 'E_POSTE_NON_AUTORISE' }] })
    }
    await PosteService.noterUtilisateur(ctx.poste, user.id)
    return next()
  }
}
