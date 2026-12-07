/*
| Accès à l'API AdonisJS. Remplace l'ancien lib/store.tsx (données simulées) :
| les écrans appellent maintenant le vrai serveur.
*/

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api'
const CLE_JETON = 'caisse.jeton'

export function lireJeton(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(CLE_JETON)
  } catch {
    return null
  }
}

export function ecrireJeton(jeton: string | null) {
  try {
    if (jeton) window.localStorage.setItem(CLE_JETON, jeton)
    else window.localStorage.removeItem(CLE_JETON)
  } catch {
    /* navigation privée : le jeton reste en mémoire pour la session */
  }
}

/*
| Identifiant du poste de travail : créé une fois par navigateur et gardé
| ensuite. Envoyé avec chaque requête (en-tête X-Poste) pour que le journal
| d'audit sache de quel ordinateur vient chaque action.
*/
const CLE_POSTE = 'caisse.poste'
let posteEnMemoire: string | null = null

function nouvelIdentifiant(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  const h = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0'))
  h[6] = '4' + h[6][1]
  h[8] = ((parseInt(h[8], 16) & 0x3f) | 0x80).toString(16)
  const s = h.join('')
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`
}

export function identifiantPoste(): string | null {
  if (typeof window === 'undefined') return null
  if (posteEnMemoire) return posteEnMemoire
  try {
    posteEnMemoire = window.localStorage.getItem(CLE_POSTE)
    if (!posteEnMemoire) {
      posteEnMemoire = nouvelIdentifiant()
      window.localStorage.setItem(CLE_POSTE, posteEnMemoire)
    }
  } catch {
    posteEnMemoire = posteEnMemoire ?? nouvelIdentifiant()
  }
  return posteEnMemoire
}

/** En-têtes communs : jeton de session et poste de travail */
function entetesDeBase(): Record<string, string> {
  const e: Record<string, string> = {}
  const jeton = lireJeton()
  if (jeton) e.Authorization = `Bearer ${jeton}`
  const poste = identifiantPoste()
  if (poste) e['X-Poste'] = poste
  return e
}

/** Erreur renvoyée par l'API, avec le message destiné à l'utilisateur */
export class ErreurApi extends Error {
  constructor(
    message: string,
    public status: number,
    public champ?: string,
    public code?: string
  ) {
    super(message)
  }
}

/** Appelé quand le jeton n'est plus valable (déconnexion forcée) */
let surSessionExpiree: (() => void) | null = null
export function quandSessionExpiree(fn: () => void) {
  surSessionExpiree = fn
}

type Corps = Record<string, unknown> | FormData | undefined

async function requete<T>(methode: string, chemin: string, corps?: Corps): Promise<T> {
  const entetes: Record<string, string> = { Accept: 'application/json', ...entetesDeBase() }

  let body: BodyInit | undefined
  if (corps instanceof FormData) body = corps
  else if (corps) {
    entetes['Content-Type'] = 'application/json'
    body = JSON.stringify(corps)
  }

  let rep: Response
  try {
    rep = await fetch(`${API_URL}${chemin}`, { method: methode, headers: entetes, body })
  } catch {
    throw new ErreurApi('Le serveur de caisse ne répond pas. Vérifiez la connexion réseau.', 0)
  }

  if (rep.status === 401 && !chemin.startsWith('/auth/login')) {
    ecrireJeton(null)
    surSessionExpiree?.()
  }

  const texte = await rep.text()
  const donnees = texte ? safeJson(texte) : null

  /* Poste bloqué par l'administrateur pendant la session : retour à la connexion */
  if (rep.status === 403 && donnees?.errors?.[0]?.code === 'E_POSTE_NON_AUTORISE' && !chemin.startsWith('/auth/login')) {
    ecrireJeton(null)
    surSessionExpiree?.()
  }

  if (!rep.ok) {
    const e = donnees?.errors?.[0]
    throw new ErreurApi(
      e?.message ?? donnees?.message ?? `Erreur ${rep.status}`,
      rep.status,
      e?.field,
      e?.code ?? e?.rule
    )
  }
  return donnees as T
}

function safeJson(t: string) {
  try {
    return JSON.parse(t)
  } catch {
    return { message: t }
  }
}

/** Transforme un objet de filtres en chaîne de requête, sans les valeurs vides */
export function qs(filtres: Record<string, string | number | boolean | null | undefined>) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(filtres)) {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}

export const api = {
  get: <T>(chemin: string) => requete<T>('GET', chemin),
  post: <T>(chemin: string, corps?: Corps) => requete<T>('POST', chemin, corps),
  put: <T>(chemin: string, corps?: Corps) => requete<T>('PUT', chemin, corps),
  patch: <T>(chemin: string, corps?: Corps) => requete<T>('PATCH', chemin, corps),

  /** Télécharge un export (PDF, Excel) sous le nom proposé par le serveur */
  async telecharger(chemin: string, nomParDefaut: string) {
    let rep: Response
    try {
      rep = await fetch(`${API_URL}${chemin}`, { headers: entetesDeBase() })
    } catch {
      throw new ErreurApi('Le serveur de caisse ne répond pas. Vérifiez la connexion réseau.', 0)
    }
    if (!rep.ok) {
      const t = await rep.text()
      throw new ErreurApi(safeJson(t)?.errors?.[0]?.message ?? `Erreur ${rep.status}`, rep.status)
    }
    const nom = /filename="([^"]+)"/.exec(rep.headers.get('Content-Disposition') ?? '')?.[1] ?? nomParDefaut
    const url = URL.createObjectURL(await rep.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = nom
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  },

  /** Ouvre un fichier protégé (justificatif) dans un nouvel onglet */
  async ouvrirFichier(chemin: string) {
    const rep = await fetch(`${API_URL}${chemin}`, { headers: entetesDeBase() })
    if (!rep.ok) throw new ErreurApi("Impossible d'ouvrir le fichier.", rep.status)
    const url = URL.createObjectURL(await rep.blob())
    window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  },
}
