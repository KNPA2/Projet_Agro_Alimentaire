import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Role } from '#domain/types'

/**
 * Limite une route à certains rôles.
 * Exemple : .use(middleware.role({ roles: ['responsable', 'admin'] }))
 * À placer après middleware.auth().
 */
export default class RoleMiddleware {
  async handle(ctx: HttpContext, next: NextFn, options: { roles: Role[] }) {
    const user = ctx.auth.getUserOrFail()
    if (!options.roles.includes(user.role)) {
      return ctx.response.forbidden({
        errors: [{ message: "Vous n'avez pas accès à cette fonction.", code: 'E_DROIT' }],
      })
    }
    return next()
  }
}
