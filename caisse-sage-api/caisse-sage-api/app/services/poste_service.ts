/*
| Postes de travail : reconnaître l'ordinateur d'où vient chaque requête.
|
| Un navigateur ne donne pas le nom de l'ordinateur. On combine donc :
|  - un identifiant permanent créé par le navigateur au premier lancement
|    (en-tête X-Poste) : il distingue deux ordinateurs derrière la même adresse ;
|  - l'adresse IP de la requête ;
|  - le nom de l'ordinateur retrouvé par le DNS du réseau local à partir de l'IP
|    (fonctionne quand les postes Windows sont inscrits dans le DNS, cas courant) ;
|  - le nom donné par l'administrateur dans l'écran Postes de travail.
*/
import { promises as dns } from 'node:dns'
import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import caisseConfig from '#config/caisse'
import Poste from '#models/poste'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Évite d'écrire en base à chaque requête : une mise à jour par minute et par poste au plus */
const cache = new Map<string, { poste: Poste; vuLe: number }>()
const UNE_MINUTE = 60_000

export function ipPropre(ip: string | null | undefined): string | null {
  if (!ip) return null
  return ip.replace(/^::ffff:/, '')
}

async function nomParDns(ip: string): Promise<string | null> {
  if (ip === '127.0.0.1' || ip === '::1') return 'localhost'
  try {
    const noms = await Promise.race([
      dns.reverse(ip),
      new Promise<string[]>((_, rej) => setTimeout(() => rej(new Error('délai')), 2000)),
    ])
    return noms[0] ?? null
  } catch {
    return null
  }
}

export default class PosteService {
  static identifiantValide(v: string | undefined | null): v is string {
    return Boolean(v && UUID.test(v))
  }

  /** Retrouve ou crée le poste, et met à jour IP, navigateur et dernière activité */
  static async reconnaitre(identifiant: string, ipBrute: string, navigateur: string | null): Promise<Poste> {
    const ip = ipPropre(ipBrute)
    const enCache = cache.get(identifiant)
    if (enCache && Date.now() - enCache.vuLe < UNE_MINUTE && enCache.poste.derniereIp === ip) {
      return enCache.poste
    }

    const maintenant = DateTime.now()
    let poste = await Poste.findBy('identifiant', identifiant)
    const ipChangee = !poste || poste.derniereIp !== ip
    if (!poste) {
      poste = await Poste.create({
        identifiant,
        derniereIp: ip,
        navigateur: navigateur?.slice(0, 255) ?? null,
        /* Option : un nouveau poste doit être autorisé par l'administrateur */
        autorise: !caisseConfig.postes.approbationObligatoire,
        premiereVue: maintenant,
        derniereVue: maintenant,
      })
    } else {
      poste.merge({ derniereIp: ip, navigateur: navigateur?.slice(0, 255) ?? poste.navigateur, derniereVue: maintenant })
      await poste.save()
    }
    cache.set(identifiant, { poste, vuLe: Date.now() })

    /* Nom de l'ordinateur par le DNS, en arrière-plan : la requête n'attend pas */
    if (ip && (ipChangee || !poste.nomMachine)) {
      const p = poste
      nomParDns(ip)
        .then(async (nom) => {
          if (nom && nom !== p.nomMachine) {
            p.nomMachine = nom.slice(0, 255)
            await p.save()
          }
        })
        .catch((e) => logger.debug({ err: e }, 'nom du poste introuvable'))
    }
    return poste
  }

  /** Note l'utilisateur connecté sur ce poste (pour l'écran Postes de travail) */
  static async noterUtilisateur(poste: Poste | null | undefined, userId: number) {
    if (!poste || poste.dernierUserId === userId) return
    poste.dernierUserId = userId
    await poste.save()
  }

  /** Un poste bloqué ne peut servir qu'à un administrateur (pour qu'il puisse se débloquer) */
  static estRefuse(poste: Poste | null | undefined, role: string): boolean {
    if (role === 'admin') return false
    if (!poste) return caisseConfig.postes.approbationObligatoire
    return !poste.autorise
  }

  /** Après une modification par l'administrateur */
  static oublier(identifiant: string) {
    cache.delete(identifiant)
  }
}
