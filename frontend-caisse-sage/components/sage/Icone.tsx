import type { ReactElement } from 'react'

/*
| Icônes au trait, plates, dans l'esprit des barres d'outils de Sage 100 v12 :
| un seul trait de 1,6 px qui prend la couleur du texte (currentColor).
| Seules les icônes de message (info, attention, erreur) gardent leur couleur.
*/

const ICONES: Record<string, ReactElement> = {
  nouveau: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
      <path d="M12 11v6M9 14h6" />
    </>
  ),
  ouvrir: (
    <>
      <path d="M3 6.5h6l2 2h10v10.5H3z" />
      <path d="M3 10.5h18" />
    </>
  ),
  enregistrer: (
    <>
      <path d="M4 4h13l3 3v13H4z" />
      <path d="M8 4v5h8V4" />
      <path d="M7.5 20v-6h9v6" />
    </>
  ),
  supprimer: (
    <>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="M6.5 7l1 13h9l1-13" />
      <path d="M10.5 11v5.5M13.5 11v5.5" />
    </>
  ),
  annuler: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M6.5 17.5l11-11" />
    </>
  ),
  imprimer: (
    <>
      <path d="M7 9V3.5h10V9" />
      <rect x="3.5" y="9" width="17" height="7.5" rx="1.5" />
      <path d="M7 14h10v6.5H7z" />
      <path d="M17 11.8h.01" />
    </>
  ),
  rechercher: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5.5 5.5" />
    </>
  ),
  actualiser: (
    <>
      <path d="M19.5 12a7.5 7.5 0 0 1-13.1 5" />
      <path d="M4.5 12a7.5 7.5 0 0 1 13.1-5" />
      <path d="M17.6 3.5V7h-3.5M6.4 20.5V17h3.5" />
    </>
  ),
  caisse: (
    <>
      <rect x="3" y="11" width="18" height="9" rx="1.5" />
      <path d="M6 11V5h8v6" />
      <path d="M8 8h4" />
      <path d="M3 15.5h18" />
      <path d="M10.5 18h3" />
    </>
  ),
  valider: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 12.3l2.8 2.8L16.2 9.5" />
    </>
  ),
  verrou: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="1.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <path d="M12 14.5v2.5" />
    </>
  ),
  dossier: (
    <>
      <path d="M3 6.5h6l2 2h10v11H3z" />
    </>
  ),
  admin: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8" />
    </>
  ),
  entree: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="1.5" />
      <path d="M12 9v6M9.5 12.5L12 15l2.5-2.5" />
    </>
  ),
  sortie: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="1.5" />
      <path d="M12 15V9M9.5 11.5L12 9l2.5 2.5" />
    </>
  ),
  piece: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
      <path d="M9 12h6M9 15.5h6" />
    </>
  ),
  bureau: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1" />
    </>
  ),
  deconnexion: (
    <>
      <path d="M10 4H5v16h5" />
      <path d="M15 8l4 4-4 4M19 12H9.5" />
    </>
  ),
  synchro: (
    <>
      <path d="M4 9.5h13.5L14 6" />
      <path d="M20 14.5H6.5L10 18" />
    </>
  ),
  trombone: (
    <path d="M17.5 11.5l-6.4 6.4a4 4 0 0 1-5.7-5.7l7.1-7.1a2.7 2.7 0 0 1 3.8 3.8l-7 7a1.3 1.3 0 0 1-1.9-1.9l6.4-6.4" />
  ),
  etat: (
    <>
      <path d="M5 20V4" />
      <path d="M5 20h15" />
      <path d="M9 16v-4M13 16V8M17 16v-6" />
    </>
  ),
  utilisateur: (
    <>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  menu: (
    <path d="M4 7h16M4 12h16M4 17h16" />
  ),
  chevron: <path d="M9.5 6l6 6-6 6" />,
  /* Icônes de message : en couleur, comme les boîtes de dialogue Windows */
  info: (
    <>
      <circle cx="12" cy="12" r="9" fill="#0b6bcb" stroke="none" />
      <path d="M12 10.5v6" stroke="#fff" strokeWidth="2.2" />
      <circle cx="12" cy="7.3" r="1.3" fill="#fff" stroke="none" />
    </>
  ),
  attention: (
    <>
      <path d="M12 3l9.5 17h-19z" fill="#f0a30a" stroke="none" />
      <path d="M12 9.5v5" stroke="#1d1d1d" strokeWidth="2.2" />
      <circle cx="12" cy="17.2" r="1.3" fill="#1d1d1d" stroke="none" />
    </>
  ),
  erreur: (
    <>
      <circle cx="12" cy="12" r="9" fill="#d13438" stroke="none" />
      <path d="M8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4" stroke="#fff" strokeWidth="2.2" />
    </>
  ),
  question: (
    <>
      <circle cx="12" cy="12" r="9" fill="#0b6bcb" stroke="none" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.8-.9 1.5v.6" stroke="#fff" strokeWidth="2" fill="none" />
      <circle cx="12" cy="17" r="1.2" fill="#fff" stroke="none" />
    </>
  ),
}

export function Icone({ nom, titre }: { nom: string; titre?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={titre ? undefined : true}
      role={titre ? 'img' : undefined}
    >
      {titre ? <title>{titre}</title> : null}
      {ICONES[nom] ?? ICONES.piece}
    </svg>
  )
}
