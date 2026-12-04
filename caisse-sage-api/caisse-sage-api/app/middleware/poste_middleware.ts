import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import PosteService from '#services/poste_service'
import type Poste from '#models/poste'

declare module '@adonisjs/core/http' {
  interface HttpContext {
    /** Poste de travail d'où vient la requête (null si l'en-tête X-Poste manque) */
    poste: Poste | null
  }
}

/**
 * Reconnaît le poste de travail de chaque requête (en-tête X-Poste envoyé par
 * le frontend). Ne bloque rien ici : le refus d'un poste bloqué se fait à la
 * connexion et dans le middleware auth, une fois l'utilisateur connu.
 */
export default class PosteMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    ctx.poste = null
    const id = ctx.request.header('x-poste')
    if (PosteService.identifiantValide(id)) {
      try {
        ctx.poste = await PosteService.reconnaitre(id.toLowerCase(), ctx.request.ip(), ctx.request.header('user-agent') ?? null)
      } catch (e) {
        ctx.logger.warn({ err: e }, 'poste non enregistré')
      }
    }
    return next()
  }
}
