'use client'

import { useState } from 'react'
import { api, ErreurApi } from '@/lib/api'
import { useDonnees } from '@/lib/useDonnees'
import { dateHeure } from '@/lib/format'
import type { Synchro } from '@/lib/types'
import { Bandeau, Fenetre, Statut } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { Icone } from '@/components/sage/Icone'
import { useActualisation } from '@/components/sage/Coque'

const NOMS: Record<string, string> = {
  caisses: 'Caisses',
  caissiers: 'Caissiers',
  tiers: 'Clients et fournisseurs',
  comptes: 'Plan comptable',
  journaux: 'Journaux',
  modes_reglement: 'Modes de règlement',
}

/** Synchronisation des référentiels depuis la copie de la base Sage (lecture seule) */
export default function Synchronisation() {
  const liste = useDonnees<Synchro[]>('/synchro')
  const [selection, setSelection] = useState<Synchro | null>(null)
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [resultat, setResultat] = useState<Synchro | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  useActualisation(liste.recharger)

  async function tester() {
    setTest(null)
    try {
      setTest(await api.get('/synchro/test'))
    } catch (e) {
      setTest({ ok: false, message: (e as Error).message })
    }
  }

  async function lancer() {
    setEnCours(true)
    setErreur(null)
    setResultat(null)
    try {
      setResultat(await api.post<Synchro>('/synchro'))
    } catch (e) {
      setErreur((e as ErreurApi).message)
    } finally {
      setEnCours(false)
      liste.recharger()
    }
  }

  const affiche = resultat ?? selection

  return (
    <Fenetre
      titre="Synchronisation des référentiels Sage"
      icone="synchro"
      pied={
        <>
          <button type="button" className="btn" onClick={tester}>
            <Icone nom="rechercher" /> Tester la connexion
          </button>
          <div className="droite">
            <button type="button" className="btn defaut" disabled={enCours} onClick={lancer}>
              <Icone nom="actualiser" /> {enCours ? 'Synchronisation…' : 'Synchroniser maintenant'}
            </button>
          </div>
        </>
      }
    >
      <Bandeau>
        L&apos;application lit la copie de la base Sage (caisses, caissiers, clients, fournisseurs, plan comptable,
        journaux, modes de règlement). Elle n&apos;écrit rien dans Sage. Un élément supprimé dans Sage est mis en sommeil
        ici, jamais effacé. En ligne de commande : <code>node ace sage:sync</code>.
      </Bandeau>
      {test ? <Bandeau type={test.ok ? 'ok' : 'erreur'}>{test.message}</Bandeau> : null}
      {erreur ? <Bandeau type="erreur">{erreur}</Bandeau> : null}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 6, flex: 1, minHeight: 0 }}>
        <Grille
          colonnes={[
            { cle: 'debut', titre: 'Début', largeur: 130, rendu: (s) => dateHeure(s.debut) },
            { cle: 'fin', titre: 'Fin', largeur: 130, rendu: (s) => dateHeure(s.fin) },
            {
              cle: 'statut',
              titre: 'Résultat',
              largeur: 90,
              rendu: (s) => (
                <Statut
                  code={s.statut === 'reussi' ? 'validee' : s.statut === 'echec' ? 'brouillon' : 'cloturee'}
                  libelle={s.statut === 'reussi' ? 'Réussie' : s.statut === 'echec' ? 'Échec' : 'En cours'}
                />
              ),
            },
            { cle: 'message', titre: 'Message', largeur: 260, rendu: (s) => s.message ?? '' },
          ]}
          lignes={liste.donnees ?? []}
          chargement={liste.chargement}
          selection={selection?.id ?? null}
          surSelection={(s) => {
            setResultat(null)
            setSelection(s)
          }}
        />
        <fieldset className="cadre" style={{ overflow: 'auto' }}>
          <legend>Détail</legend>
          {affiche?.detail ? (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Référentiel</th>
                  <th>Lus</th>
                  <th>Créés</th>
                  <th>Modifiés</th>
                  <th>Sommeil</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(affiche.detail).map(([k, d]) => (
                  <tr key={k}>
                    <td>{NOMS[k] ?? k}</td>
                    <td style={{ textAlign: 'right' }}>{d.lus}</td>
                    <td style={{ textAlign: 'right' }}>{d.crees}</td>
                    <td style={{ textAlign: 'right' }}>{d.modifies}</td>
                    <td style={{ textAlign: 'right' }}>{d.desactives}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <span className="aide">{affiche?.message ?? 'Sélectionnez une synchronisation.'}</span>
          )}
        </fieldset>
      </div>
    </Fenetre>
  )
}
