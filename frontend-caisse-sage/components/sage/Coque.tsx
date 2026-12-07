'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '@/lib/auth'
import { SECTIONS, autorise, titrePour } from '@/lib/menu'
import { ROLES, date } from '@/lib/format'
import { Icone } from './Icone'
import { Dialogue, useMessages } from './Dialogue'
import { api } from '@/lib/api'
import { useDonnees } from '@/lib/useDonnees'
import type { Poste } from '@/lib/types'

const SOCIETE = process.env.NEXT_PUBLIC_SOCIETE ?? 'SOCIÉTÉ'
const CLE_FENETRES = 'caisse.fenetres'

/** Demande aux écrans de recharger leurs données (bouton Actualiser) */
export function demanderActualisation() {
  window.dispatchEvent(new Event('caisse:actualiser'))
}

/** Les écrans s'abonnent ici pour réagir au bouton Actualiser */
export function useActualisation(fn: () => void) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const h = () => ref.current()
    window.addEventListener('caisse:actualiser', h)
    return () => window.removeEventListener('caisse:actualiser', h)
  }, [])
}

/**
 * Cadre de l'application, à la manière de Sage 100c :
 * barre de titre, menus texte, barre d'outils, barre de navigation à gauche,
 * fenêtres ouvertes en onglets, barre d'état.
 */
export function Coque({ children }: { children: ReactNode }) {
  const { user, chargement, deconnecter } = useAuth()
  const chemin = usePathname()
  const router = useRouter()
  const messages = useMessages()
  const [menuOuvert, setMenuOuvert] = useState<string | null>(null)
  const [section, setSection] = useState('caisse')
  const [fenetres, setFenetres] = useState<string[]>([])
  const [motDePasse, setMotDePasse] = useState(false)
  const barreMenus = useRef<HTMLDivElement>(null)

  /* Pas connecté : écran de connexion */
  useEffect(() => {
    if (!chargement && !user) router.replace('/login')
  }, [chargement, user, router])

  /* Fenêtres ouvertes, gardées pour la session */
  useEffect(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(CLE_FENETRES) ?? '[]')
      if (Array.isArray(s)) setFenetres(s)
    } catch {
      /* rien */
    }
  }, [])
  useEffect(() => {
    if (!chemin || chemin === '/login') return
    setFenetres((f) => {
      const n = f.includes(chemin) ? f : [...f, chemin].slice(-8)
      try {
        sessionStorage.setItem(CLE_FENETRES, JSON.stringify(n))
      } catch {
        /* rien */
      }
      return n
    })
    const s = SECTIONS.find((x) => x.entrees.some((e) => chemin.startsWith(e.href)))
    if (s) setSection(s.id)
  }, [chemin])

  /* Fermer les menus au clic ailleurs ou sur Échap */
  useEffect(() => {
    const clic = (e: MouseEvent) => {
      if (!barreMenus.current?.contains(e.target as Node)) setMenuOuvert(null)
    }
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOuvert(null)
    document.addEventListener('mousedown', clic)
    document.addEventListener('keydown', touche)
    return () => {
      document.removeEventListener('mousedown', clic)
      document.removeEventListener('keydown', touche)
    }
  }, [])

  useEffect(() => setMenuOuvert(null), [chemin])

  const { donnees: poste } = useDonnees<Poste | null>(user ? '/poste' : null)

  if (chargement || !user) return <div className="chargement">Chargement…</div>

  const role = user.role
  const sectionsVisibles = SECTIONS.filter((s) => autorise(s.roles, role)).map((s) => ({
    ...s,
    entrees: s.entrees.filter((e) => autorise(e.roles, role)),
  }))
  const sectionActive = sectionsVisibles.find((s) => s.id === section) ?? sectionsVisibles[0]

  function fermerFenetre(href: string) {
    const reste = fenetres.filter((f) => f !== href)
    setFenetres(reste)
    try {
      sessionStorage.setItem(CLE_FENETRES, JSON.stringify(reste))
    } catch {
      /* rien */
    }
    if (href === chemin) router.push(reste[reste.length - 1] ?? '/bureau')
  }

  function fermerTout() {
    setFenetres([])
    try {
      sessionStorage.removeItem(CLE_FENETRES)
    } catch {
      /* rien */
    }
    router.push('/bureau')
  }

  async function quitter() {
    if (await messages.confirmer('Voulez-vous vous déconnecter ?', 'Déconnexion')) {
      await deconnecter()
      router.replace('/login')
    }
  }

  const menu = (id: string, libelle: string, contenu: ReactNode) => (
    <div className={`menu${menuOuvert === id ? ' ouvert' : ''}`}>
      <button
        type="button"
        onClick={() => setMenuOuvert(menuOuvert === id ? null : id)}
        onMouseEnter={() => menuOuvert && setMenuOuvert(id)}
        aria-haspopup="menu"
        aria-expanded={menuOuvert === id}
      >
        {libelle}
      </button>
      {menuOuvert === id ? (
        <div className="liste" role="menu">
          {contenu}
        </div>
      ) : null}
    </div>
  )

  const lien = (href: string, titre: string) => (
    <Link key={href} href={href} role="menuitem">
      {titre}
    </Link>
  )

  const sectionMenu = (id: string) => sectionsVisibles.find((s) => s.id === id)?.entrees ?? []

  return (
    <div className="app">
      <div className="barre-titre">
        <span className="logo" aria-hidden="true">
          <Icone nom="caisse" />
        </span>
        <span className="produit">Caisse connectée</span>
        <span className="societe">{SOCIETE}</span>
        {chemin ? <span className="document">{titrePour(chemin)}</span> : null}
        <span className="boutons-fenetre" aria-hidden="true">
          <span className="reduire" />
          <span className="agrandir" />
          <span className="fermer" />
        </span>
      </div>

      <nav className="barre-menus" ref={barreMenus} aria-label="Menus">
        {menu(
          'fichier',
          'Fichier',
          <>
            {lien('/bureau', 'Bureau')}
            <button type="button" role="menuitem" onClick={() => setMotDePasse(true)}>
              Changer de mot de passe…
            </button>
            <hr />
            <button type="button" role="menuitem" onClick={() => window.print()}>
              Imprimer <span className="raccourci">Ctrl+P</span>
            </button>
            <hr />
            <button type="button" role="menuitem" onClick={quitter}>
              Déconnexion
            </button>
          </>
        )}
        {menu('structure', 'Structure', <>{sectionMenu('structure').map((e) => lien(e.href, e.titre))}</>)}
        {menu(
          'traitement',
          'Traitement',
          <>
            {sectionMenu('caisse').map((e) => lien(e.href, e.titre))}
            <hr />
            {sectionMenu('traitement').map((e) => lien(e.href, e.titre))}
          </>
        )}
        {menu('etat', 'État', <>{sectionMenu('etat').map((e) => lien(e.href, e.titre))}</>)}
        {sectionMenu('admin').length
          ? menu('admin', 'Administration', <>{sectionMenu('admin').map((e) => lien(e.href, e.titre))}</>)
          : null}
        {menu(
          'fenetre',
          'Fenêtre',
          <>
            <button type="button" role="menuitem" onClick={() => chemin && fermerFenetre(chemin)}>
              Fermer
            </button>
            <button type="button" role="menuitem" onClick={fermerTout}>
              Fermer tout
            </button>
            {fenetres.length ? <hr /> : null}
            {fenetres.map((f, i) => lien(f, `${i + 1} ${titrePour(f)}`))}
          </>
        )}
        {menu(
          'aide',
          '?',
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() =>
                messages.informer(
                  <>
                    <b>Entrée</b> ou double-clic : ouvrir l&apos;élément sélectionné
                    <br />
                    <b>Flèches</b> : se déplacer dans une liste
                    <br />
                    <b>Échap</b> : fermer une fenêtre de saisie
                    <br />
                    <b>Entrée</b> dans une fenêtre de saisie : enregistrer
                  </>,
                  'Raccourcis clavier'
                )
              }
            >
              Raccourcis clavier
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() =>
                messages.informer(
                  "Application de caisse connectée à Sage 100c. Les opérations sont saisies ici puis transférées dans Sage par le responsable.",
                  'À propos'
                )
              }
            >
              À propos…
            </button>
          </>
        )}
      </nav>

      <div className="barre-outils" role="toolbar" aria-label="Barre d'outils">
        <Link className="outil" href="/bureau" title="Bureau">
          <Icone nom="bureau" />
          <span className="lib">Bureau</span>
        </Link>
        <span className="separateur" />
        {autorise(['caissier', 'responsable', 'admin'], role) ? (
          <Link className="outil" href="/caisse/ouverture" title="Ouverture de caisse">
            <Icone nom="caisse" />
            <span className="lib">Ouverture</span>
          </Link>
        ) : null}
        <Link className="outil" href="/caisse/reglements-clients" title="Saisie des règlements clients">
          <Icone nom="entree" />
          <span className="lib">Règlements</span>
        </Link>
        <Link className="outil" href="/caisse/mouvements" title="Mouvements de caisse">
          <Icone nom="sortie" />
          <span className="lib">Mouvements</span>
        </Link>
        {autorise(['caissier', 'responsable', 'admin'], role) ? (
          <Link className="outil" href="/caisse/fermeture" title="Fermeture de caisse">
            <Icone nom="verrou" />
            <span className="lib">Fermeture</span>
          </Link>
        ) : null}
        <span className="separateur" />
        <Link className="outil" href="/traitement/journees" title="Contrôle et validation des journées">
          <Icone nom="valider" />
          <span className="lib">Journées</span>
        </Link>
        <span className="separateur" />
        <button type="button" className="outil" title="Imprimer la fenêtre" onClick={() => window.print()}>
          <Icone nom="imprimer" />
          <span className="lib">Imprimer</span>
        </button>
        <button type="button" className="outil" title="Actualiser" onClick={demanderActualisation}>
          <Icone nom="actualiser" />
          <span className="lib">Actualiser</span>
        </button>
        <span className="separateur" />
        <span className="extensible" />
        <span className="utilisateur-outil" title={ROLES[role]}>
          <Icone nom="utilisateur" />
          <span>
            <b>{user.nom}</b>
            <small>{ROLES[role]}</small>
          </span>
        </span>
        <button type="button" className="outil" title="Déconnexion" onClick={quitter}>
          <Icone nom="deconnexion" />
          <span className="lib">Quitter</span>
        </button>
      </div>

      <div className="zone">
        <aside className="navigation" aria-label="Barre de navigation">
          <div className="entete">
            {sectionActive ? <Icone nom={sectionActive.icone} /> : null}
            <span>{sectionActive?.titre}</span>
          </div>
          <div className="taches">
            <Link href="/bureau" className={chemin === '/bureau' ? 'actif' : undefined}>
              <Icone nom="bureau" />
              <span>Bureau</span>
            </Link>
            {sectionActive?.entrees.map((e) => (
              <Link key={e.href} href={e.href} className={chemin?.startsWith(e.href) ? 'actif' : undefined}>
                <Icone nom="chevron" />
                <span>{e.titre}</span>
              </Link>
            ))}
          </div>
          <div className="sections">
            {sectionsVisibles.map((s) => (
              <button
                key={s.id}
                type="button"
                className={s.id === sectionActive?.id ? 'actif' : undefined}
                onClick={() => setSection(s.id)}
              >
                <Icone nom={s.icone} />
                <span>{s.titre}</span>
              </button>
            ))}
          </div>
        </aside>

        <main className="espace">
          {fenetres.length ? (
            <div className="onglets-fenetres">
              {fenetres.map((f) => (
                <Link key={f} href={f} className={f === chemin ? 'actif' : undefined} title={titrePour(f)}>
                  <span>{titrePour(f)}</span>
                  <span
                    className="fermer"
                    role="button"
                    aria-label={`Fermer ${titrePour(f)}`}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      fermerFenetre(f)
                    }}
                  >
                    ×
                  </span>
                </Link>
              ))}
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <footer className="barre-etat">
        <span className="extensible">Prêt</span>
        <span>{SOCIETE}</span>
        <span title={poste ? `${poste.derniereIp ?? ''} ${poste.nomMachine ?? ''}`.trim() : undefined}>
          Poste : {poste?.libelle ?? '—'}
        </span>
        <span>
          {user.nom} ({ROLES[role]})
        </span>
        <span>{user.caisse ? `Caisse ${user.caisse.sageCaNo} — ${user.caisse.intitule}` : 'Toutes caisses'}</span>
        <span>{date(new Date().toISOString(), true)}</span>
      </footer>

      {motDePasse ? <ChangerMotDePasse surFermer={() => setMotDePasse(false)} /> : null}
    </div>
  )
}

function ChangerMotDePasse({ surFermer }: { surFermer: () => void }) {
  const messages = useMessages()
  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  async function valider() {
    if (nouveau.length < 8) return setErreur('Le nouveau mot de passe doit faire au moins 8 caractères.')
    if (nouveau !== confirmation) return setErreur('La confirmation ne correspond pas.')
    try {
      await api.post('/auth/mot-de-passe', { actuel, nouveau })
      surFermer()
      await messages.informer('Mot de passe modifié.')
    } catch (e) {
      setErreur((e as Error).message)
    }
  }

  return (
    <Dialogue
      titre="Changer de mot de passe"
      largeur={400}
      surFermer={surFermer}
      surValider={valider}
      pied={
        <>
          <button type="button" className="btn defaut" onClick={valider}>
            OK
          </button>
          <button type="button" className="btn" onClick={surFermer}>
            Annuler
          </button>
        </>
      }
    >
      <div className="formulaire">
        <label htmlFor="mdp-actuel">Mot de passe actuel</label>
        <input id="mdp-actuel" type="password" value={actuel} onChange={(e) => setActuel(e.target.value)} />
        <label htmlFor="mdp-nouveau">Nouveau</label>
        <input id="mdp-nouveau" type="password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
        <label htmlFor="mdp-confirm">Confirmation</label>
        <input id="mdp-confirm" type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
      </div>
      {erreur ? <p className="negatif">{erreur}</p> : null}
    </Dialogue>
  )
}
