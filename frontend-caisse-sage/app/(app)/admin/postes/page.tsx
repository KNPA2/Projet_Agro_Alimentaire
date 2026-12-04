'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useDonnees } from '@/lib/useDonnees'
import { dateHeure } from '@/lib/format'
import type { Poste } from '@/lib/types'
import { Bandeau, Fenetre, Statut } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { Dialogue, useMessages } from '@/components/sage/Dialogue'
import { Icone } from '@/components/sage/Icone'
import { useActualisation } from '@/components/sage/Coque'

/** Navigateur lisible à partir du user-agent */
function navigateur(ua: string | null): string {
  if (!ua) return ''
  const n = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur'
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${n} / ${os}` : n
}

/**
 * Postes de travail : chaque ordinateur qui utilise l'application, son nom,
 * son adresse, le dernier utilisateur et ce qu'il a fait (journal d'audit).
 */
export default function Postes() {
  const { a } = useAuth()
  const router = useRouter()
  const messages = useMessages()
  const liste = useDonnees<{ approbationObligatoire: boolean; postes: Poste[] }>('/postes')
  const { donnees: moi } = useDonnees<Poste | null>('/poste')
  const [selection, setSelection] = useState<Poste | null>(null)
  const [renommer, setRenommer] = useState<Poste | null>(null)
  const [nom, setNom] = useState('')
  useActualisation(liste.recharger)
  const admin = a('admin')

  async function modifier(p: Poste, d: { nom?: string | null; autorise?: boolean }) {
    try {
      const maj = await api.patch<Poste>(`/postes/${p.id}`, d)
      await liste.recharger()
      setSelection({ ...p, ...maj })
    } catch (e) {
      messages.erreur((e as Error).message)
    }
  }

  async function basculer(p: Poste) {
    if (p.autorise) {
      const ok = await messages.confirmer(
        <>
          Bloquer le poste <b>{p.libelle}</b> ? Plus personne ne pourra se connecter depuis cet ordinateur, sauf un administrateur.
        </>,
        'Bloquer un poste'
      )
      if (!ok) return
    }
    await modifier(p, { autorise: !p.autorise })
  }

  return (
    <Fenetre
      titre="Postes de travail"
      icone="bureau"
      complement={liste.donnees ? `${liste.donnees.postes.length} poste(s)` : undefined}
      pied={
        <>
          <button
            type="button"
            className="btn"
            disabled={!selection}
            onClick={() => selection && router.push(`/admin/audit?posteId=${selection.id}`)}
          >
            <Icone nom="rechercher" /> Historique des actions
          </button>
          {admin ? (
            <>
              <button
                type="button"
                className="btn"
                disabled={!selection}
                onClick={() => {
                  if (!selection) return
                  setNom(selection.nom ?? '')
                  setRenommer(selection)
                }}
              >
                Renommer
              </button>
              <button type="button" className="btn" disabled={!selection} onClick={() => selection && basculer(selection)}>
                <Icone nom={selection?.autorise === false ? 'valider' : 'verrou'} />{' '}
                {selection?.autorise === false ? 'Autoriser' : 'Bloquer'}
              </button>
            </>
          ) : null}
        </>
      }
    >
      <Bandeau>
        Chaque ordinateur reçoit un identifiant à sa première connexion. Toutes les actions (saisies, clôtures, validations,
        transferts…) sont enregistrées avec le poste d&apos;où elles viennent. Le nom de la machine est retrouvé par le réseau
        quand c&apos;est possible ; donnez sinon un nom à chaque poste.
        {liste.donnees?.approbationObligatoire
          ? ' Option active : un nouveau poste doit être autorisé par l’administrateur avant toute connexion.'
          : ''}
        {moi ? (
          <>
            {' '}
            Vous êtes sur <b>{moi.libelle}</b>.
          </>
        ) : null}
      </Bandeau>
      {liste.erreur ? <Bandeau type="erreur">{liste.erreur}</Bandeau> : null}
      <Grille<Poste>
        colonnes={[
          {
            cle: 'libelle',
            titre: 'Poste',
            largeur: 150,
            rendu: (p) => (
              <>
                {p.libelle}
                {moi?.id === p.id ? ' (ce poste)' : ''}
              </>
            ),
          },
          { cle: 'nomMachine', titre: 'Nom de la machine', largeur: 160, rendu: (p) => p.nomMachine ?? '' },
          { cle: 'derniereIp', titre: 'Adresse IP', largeur: 100, rendu: (p) => p.derniereIp ?? '' },
          { cle: 'navigateur', titre: 'Navigateur', largeur: 105, rendu: (p) => navigateur(p.navigateur) },
          { cle: 'dernierUtilisateur', titre: 'Dernier utilisateur', largeur: 120, rendu: (p) => p.dernierUtilisateur?.nom ?? '' },
          { cle: 'derniereVue', titre: 'Dernière activité', largeur: 112, rendu: (p) => dateHeure(p.derniereVue) },
          { cle: 'premiereVue', titre: 'Première connexion', largeur: 112, rendu: (p) => dateHeure(p.premiereVue) },
          { cle: 'nbOperations', titre: 'Opérations', largeur: 75, align: 'droite' },
          { cle: 'nbActions', titre: 'Actions', largeur: 60, align: 'droite' },
          {
            cle: 'autorise',
            titre: 'État',
            largeur: 78,
            valeur: (p) => (p.autorise ? 1 : 0),
            rendu: (p) => <Statut code={p.autorise ? 'validee' : 'brouillon'} libelle={p.autorise ? 'Autorisé' : 'Bloqué'} />,
          },
        ]}
        lignes={liste.donnees?.postes ?? []}
        chargement={liste.chargement}
        selection={selection?.id ?? null}
        surSelection={setSelection}
        surOuverture={(p) => router.push(`/admin/audit?posteId=${p.id}`)}
        vide="Aucun poste enregistré"
      />

      {renommer ? (
        <Dialogue
          titre="Nom du poste"
          surFermer={() => setRenommer(null)}
          pied={
            <>
              <button
                type="button"
                className="btn defaut"
                onClick={async () => {
                  await modifier(renommer, { nom: nom.trim() || null })
                  setRenommer(null)
                }}
              >
                OK
              </button>
              <button type="button" className="btn" onClick={() => setRenommer(null)}>
                Annuler
              </button>
            </>
          }
        >
          <div className="formulaire">
            <label htmlFor="poste-nom">Nom</label>
            <input id="poste-nom" maxLength={60} value={nom} autoFocus placeholder="ex. Caisse boutique 1" onChange={(e) => setNom(e.target.value)} />
            <label>Machine</label>
            <input readOnly value={`${renommer.nomMachine ?? 'non retrouvé'} — ${renommer.derniereIp ?? ''}`} />
            <label>Identifiant</label>
            <input readOnly value={renommer.identifiant} />
          </div>
        </Dialogue>
      ) : null}
    </Fenetre>
  )
}
