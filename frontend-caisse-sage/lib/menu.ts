import type { Role } from './types'

export interface EntreeMenu {
  titre: string
  href: string
  roles?: Role[]
  raccourci?: string
}

export interface Section {
  id: string
  titre: string
  icone: string
  roles?: Role[]
  entrees: EntreeMenu[]
}

const SAISIE: Role[] = ['caissier', 'responsable', 'admin']

/** Barre de navigation (à gauche) et menus Structure / Traitement, comme dans Sage */
export const SECTIONS: Section[] = [
  {
    id: 'caisse',
    titre: 'Caisse',
    icone: 'caisse',
    entrees: [
      { titre: 'Ouverture de caisse', href: '/caisse/ouverture', roles: SAISIE },
      { titre: 'Saisie des règlements clients', href: '/caisse/reglements-clients' },
      { titre: 'Règlements fournisseurs', href: '/caisse/reglements-fournisseurs' },
      { titre: 'Mouvements de caisse', href: '/caisse/mouvements' },
      { titre: 'Fermeture de caisse', href: '/caisse/fermeture', roles: SAISIE },
    ],
  },
  {
    id: 'traitement',
    titre: 'Traitement',
    icone: 'valider',
    entrees: [
      { titre: 'Contrôle et validation des journées', href: '/traitement/journees' },
      { titre: 'Transfert vers Sage', href: '/traitement/transfert', roles: ['responsable', 'comptable', 'admin'] },
      { titre: 'Rapprochement Sage', href: '/traitement/rapprochement', roles: ['responsable', 'comptable', 'admin'] },
    ],
  },
  {
    id: 'etat',
    titre: 'État',
    icone: 'etat',
    entrees: [
      { titre: 'Journal de caisse', href: '/etat/journal' },
      { titre: 'Récapitulatifs', href: '/etat/recapitulatif' },
    ],
  },
  {
    id: 'structure',
    titre: 'Structure',
    icone: 'dossier',
    entrees: [
      { titre: 'Clients', href: '/structure/clients' },
      { titre: 'Fournisseurs', href: '/structure/fournisseurs' },
      { titre: 'Plan comptable', href: '/structure/comptes' },
      { titre: 'Caisses', href: '/structure/caisses' },
      { titre: 'Modes de règlement', href: '/structure/modes' },
    ],
  },
  {
    id: 'admin',
    titre: 'Administration',
    icone: 'admin',
    roles: ['responsable', 'comptable', 'admin'],
    entrees: [
      { titre: 'Utilisateurs', href: '/admin/utilisateurs', roles: ['admin'] },
      { titre: "Journal d'audit", href: '/admin/audit', roles: ['responsable', 'comptable', 'admin'] },
      { titre: 'Postes de travail', href: '/admin/postes', roles: ['responsable', 'comptable', 'admin'] },
      { titre: 'Synchronisation Sage', href: '/admin/synchronisation', roles: ['admin'] },
    ],
  },
]

export function autorise(roles: Role[] | undefined, role: Role | undefined) {
  return !roles || (role !== undefined && roles.includes(role))
}

/** Titre de la fenêtre pour une adresse donnée */
export function titrePour(chemin: string): string {
  if (chemin === '/bureau') return 'Bureau'
  for (const s of SECTIONS) {
    for (const e of s.entrees) if (chemin.startsWith(e.href)) return e.titre
  }
  return 'Caisse'
}
