import app from '@adonisjs/core/services/app'
import { HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import { RegleMetierError } from '#domain/types'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = !app.inProduction

  async handle(error: unknown, ctx: HttpContext) {
    /* Règle métier non respectée : 422 avec un message lisible par le caissier */
    if (error instanceof RegleMetierError) {
      return ctx.response.status(422).send({
        errors: [{ message: error.message, code: error.code, field: error.champ }],
      })
    }
    /* Violation d'unicité PostgreSQL (ex. deux journées ouvertes sur la même caisse) */
    if (isPgError(error) && error.code === '23505') {
      return ctx.response.status(409).send({
        errors: [{ message: messageUnicite(error.constraint), code: 'E_DOUBLON' }],
      })
    }

    /*
    | Erreur technique (base, réseau, bug) : l'utilisateur ne voit JAMAIS le détail
    | (requêtes SQL, noms de tables, chemins). Le détail complet part dans le
    | journal de l'API (terminal ou fichier), avec une référence pour le retrouver.
    */
    const status = Number((error as { status?: number })?.status ?? 500)
    if (status >= 500 || isPgError(error) || estErreurReseau(error)) {
      const reference = Date.now().toString(36).toUpperCase()
      ctx.logger.error({ err: error, reference }, 'erreur technique')
      return ctx.response.status(500).send({
        errors: [{ message: messageTechnique(error, reference), code: 'E_TECHNIQUE', reference }],
      })
    }
    return super.handle(error, ctx)
  }

  async report(error: unknown, ctx: HttpContext) {
    if (error instanceof RegleMetierError) return
    return super.report(error, ctx)
  }
}

/** Erreur PostgreSQL : son code est un SQLSTATE de 5 caractères (23505, 42P01…) */
function isPgError(e: unknown): e is { code: string; constraint?: string } {
  return typeof e === 'object' && e !== null && /^\d{2}[0-9A-Z]{3}$/.test(String((e as any).code ?? ''))
}

function estErreurReseau(e: unknown) {
  return /^(ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ESOCKET|ELOGIN|ETIMEOUT)$/.test(String((e as any)?.code ?? ''))
}

/** Message affiché à l'utilisateur : clair, sans aucun détail technique */
function messageTechnique(e: unknown, reference: string) {
  const code = String((e as any)?.code ?? '')
  if (code === '42P01' || code === '42703') {
    return `La base de l'application n'est pas à jour. L'administrateur doit lancer « node ace migration:run ». (réf. ${reference})`
  }
  if (estErreurReseau(e)) {
    return `Le serveur ne parvient pas à joindre sa base de données. Prévenez l'administrateur. (réf. ${reference})`
  }
  return `Une erreur technique est survenue. Prévenez l'administrateur en donnant la référence ${reference}.`
}

function messageUnicite(contrainte?: string) {
  switch (contrainte) {
    case 'journees_une_ouverte_par_caisse':
      return 'Une journée est déjà ouverte sur cette caisse.'
    case 'journees_caisse_id_date_unique':
      return 'Une journée existe déjà pour cette caisse à cette date.'
    case 'operations_annule_id_unique':
      return 'Cette opération a déjà été annulée.'
    case 'users_login_unique':
      return 'Cet identifiant est déjà utilisé.'
    default:
      return 'Cet enregistrement existe déjà.'
  }
}
