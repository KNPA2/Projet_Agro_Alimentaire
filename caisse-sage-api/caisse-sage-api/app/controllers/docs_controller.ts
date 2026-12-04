import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import { readFile } from 'node:fs/promises'

/*
| Documentation interactive de l'API, générée depuis docs/api/openapi.json :
|   /docs          Swagger UI : essayer chaque route depuis le navigateur
|   /redoc         Redoc : documentation à lire, pour la présentation
|   /openapi.json  /openapi.yaml : la spécification (à importer dans Postman, Insomnia…)
|
| Les pages chargent Swagger UI et Redoc depuis le CDN jsDelivr : le navigateur
| doit avoir accès à Internet. La spécification, elle, est servie par l'API.
*/
const fichier = (nom: string) => app.makePath('docs', 'api', nom)

const SWAGGER = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>API Caisse Sage 100c — Swagger</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css" />
  <style>body { margin: 0 } .topbar { display: none }</style>
</head>
<body>
  <div id="swagger"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    /* Identifiant de poste de travail pour le journal d'audit (comme l'interface de caisse) */
    function poste() {
      try {
        let id = localStorage.getItem('caisse.poste.swagger')
        if (!id) { id = crypto.randomUUID(); localStorage.setItem('caisse.poste.swagger', id) }
        return id
      } catch { return '00000000-0000-4000-8000-000000000000' }
    }
    const ui = SwaggerUIBundle({
      url: '/openapi.json',
      dom_id: '#swagger',
      deepLinking: true,
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'none',
      filter: true,
      tryItOutEnabled: true,
      requestInterceptor: (req) => { req.headers['X-Poste'] = poste(); return req },
      /* Après une connexion réussie, le jeton est mis dans « Authorize » tout seul */
      responseInterceptor: (res) => {
        if (res.ok && /\\/api\\/auth\\/login$/.test(res.url) && res.body && res.body.token) {
          ui.preauthorizeApiKey('jeton', res.body.token)
        }
        return res
      },
    })
  </script>
</body>
</html>`

const REDOC = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>API Caisse Sage 100c — Documentation</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>body { margin: 0 }</style>
</head>
<body>
  <redoc spec-url="/openapi.json" hide-download-button="false" expand-responses="200,201" required-props-first="true"></redoc>
  <script src="https://cdn.jsdelivr.net/npm/redoc@2/bundles/redoc.standalone.js"></script>
</body>
</html>`

export default class DocsController {
  async swagger({ response }: HttpContext) {
    return response.header('Content-Type', 'text/html; charset=utf-8').send(SWAGGER)
  }

  async redoc({ response }: HttpContext) {
    return response.header('Content-Type', 'text/html; charset=utf-8').send(REDOC)
  }

  async json({ response }: HttpContext) {
    return response.header('Content-Type', 'application/json; charset=utf-8').send(await readFile(fichier('openapi.json'), 'utf8'))
  }

  async yaml({ response }: HttpContext) {
    return response.header('Content-Type', 'application/yaml; charset=utf-8').send(await readFile(fichier('openapi.yaml'), 'utf8'))
  }
}
