'use client'

import { useMemo, useState } from 'react'
import { api } from '@/lib/api'
import { useCaisseActive } from '@/lib/caisseActive'
import { useDonnees } from '@/lib/useDonnees'
import { date, montant } from '@/lib/format'
import type { Coupure, Parametres } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Icone } from '@/components/sage/Icone'
import { useMessages } from '@/components/sage/Dialogue'
import { useActualisation } from '@/components/sage/Coque'
import { EnteteCaisse } from '@/components/ecrans/EnteteCaisse'

const cle = (c: Coupure) => `${c.type}-${c.valeur}`

/** Fermeture de caisse : comptage des billets et pièces FCFA, écart, commentaire */
export default function Fermeture() {
  const messages = useMessages()
  const c = useCaisseActive()
  const { donnees: parametres } = useDonnees<Parametres>('/parametres')
  const [quantites, setQuantites] = useState<Record<string, string>>({})
  const [commentaire, setCommentaire] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  useActualisation(c.recharger)

  const journee = c.etat?.journee
  const solde = c.etat?.solde
  const coupures = parametres?.coupures ?? []

  const compte = useMemo(
    () => coupures.reduce((s, cp) => s + cp.valeur * (Number(quantites[cle(cp)]) || 0), 0),
    [coupures, quantites]
  )
  const theorique = solde?.theoriqueEspeces ?? 0
  const ecart = compte - theorique

  async function cloturer() {
    if (!journee) return
    setErreur(null)
    if (ecart !== 0 && commentaire.trim().length < 5) {
      return setErreur(`Écart de ${montant(ecart)} FCFA : expliquez-le dans le commentaire.`)
    }
    const ok = await messages.confirmer(
      <>
        Clôturer la journée du <b>{date(journee.date, true)}</b> ?
        <br />
        Espèces comptées : <b>{montant(compte)} FCFA</b>, écart : <b>{montant(ecart)} FCFA</b>.
        <br />
        Après la clôture, plus aucune saisie n&apos;est possible sur cette journée.
      </>,
      'Fermeture de caisse'
    )
    if (!ok) return
    setEnvoi(true)
    try {
      await api.post(`/journees/${journee.id}/cloture`, {
        comptage: coupures.map((cp) => ({ ...cp, quantite: Number(quantites[cle(cp)]) || 0 })),
        commentaire: commentaire.trim() || null,
      })
      setQuantites({})
      setCommentaire('')
      await c.recharger()
      await messages.informer('Journée clôturée. Elle doit maintenant être validée par le responsable.', 'Fermeture de caisse')
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setEnvoi(false)
    }
  }

  const tableau = (type: 'billet' | 'piece') => (
    <table>
      <thead>
        <tr>
          <th>{type === 'billet' ? 'Billets' : 'Pièces'}</th>
          <th style={{ textAlign: 'right' }}>Quantité</th>
          <th style={{ textAlign: 'right' }}>Total</th>
        </tr>
      </thead>
      <tbody>
        {coupures
          .filter((cp) => cp.type === type)
          .map((cp) => {
            const q = Number(quantites[cle(cp)]) || 0
            return (
              <tr key={cle(cp)}>
                <td>{montant(cp.valeur)}</td>
                <td style={{ textAlign: 'right' }}>
                  <input
                    aria-label={`${type === 'billet' ? 'Billets' : 'Pièces'} de ${cp.valeur}`}
                    inputMode="numeric"
                    value={quantites[cle(cp)] ?? ''}
                    disabled={!journee}
                    onChange={(e) => setQuantites((s) => ({ ...s, [cle(cp)]: e.target.value.replace(/\D/g, '') }))}
                  />
                </td>
                <td style={{ textAlign: 'right' }}>{q ? montant(q * cp.valeur) : ''}</td>
              </tr>
            )
          })}
      </tbody>
    </table>
  )

  return (
    <Fenetre
      titre="Fermeture de caisse"
      icone="verrou"
      pied={
        <>
          <button type="button" className="btn" disabled={!journee} onClick={() => setQuantites({})}>
            Effacer le comptage
          </button>
          <div className="droite">
            <button type="button" className="btn defaut" disabled={!journee || envoi} onClick={cloturer}>
              <Icone nom="verrou" /> Clôturer la journée
            </button>
          </div>
        </>
      }
    >
      <EnteteCaisse c={c} />
      {c.erreur ? <Bandeau type="erreur">{c.erreur}</Bandeau> : null}
      {c.etat && !journee ? <Bandeau>Aucune journée ouverte sur cette caisse.</Bandeau> : null}

      {journee && solde ? (
        <>
          <div className="totaux">
            <span>
              Fond : <b>{montant(solde.fond)}</b>
            </span>
            <span>
              + Entrées espèces : <b>{montant(solde.entreesEspeces)}</b>
            </span>
            <span>
              − Sorties espèces : <b>{montant(solde.sortiesEspeces)}</b>
            </span>
            <span>
              = Théorique : <b>{montant(theorique)}</b>
            </span>
            <span>
              Compté : <b>{montant(compte)}</b>
            </span>
            <span>
              Écart : <b className={ecart === 0 ? 'positif' : 'negatif'}>{montant(ecart)}</b>
            </span>
          </div>

          <div className="billetage">
            {tableau('billet')}
            {tableau('piece')}
          </div>

          <fieldset className="cadre">
            <legend>Commentaire {ecart !== 0 ? '(obligatoire : il y a un écart)' : ''}</legend>
            <textarea
              aria-label="Commentaire de clôture"
              className="champ"
              style={{ width: '100%', height: 54 }}
              maxLength={1000}
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
            />
          </fieldset>
          <p className="aide" style={{ margin: 0 }}>
            Les chèques, virements et mobile money ({montant(solde.autresModes)} FCFA) ne sont pas comptés dans le tiroir.
          </p>
        </>
      ) : null}

      {erreur ? <Bandeau type="erreur">{erreur}</Bandeau> : null}
    </Fenetre>
  )
}
