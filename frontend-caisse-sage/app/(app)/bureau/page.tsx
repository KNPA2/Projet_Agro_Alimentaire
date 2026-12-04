'use client'

import Link from 'next/link'
import { qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useCaisseActive } from '@/lib/caisseActive'
import { useDonnees } from '@/lib/useDonnees'
import { STATUTS_JOURNEE, date, dateHeure, montant } from '@/lib/format'
import type { Journee, Page, Synchro } from '@/lib/types'
import { Fenetre, Statut } from '@/components/sage/Fenetre'
import { useActualisation } from '@/components/sage/Coque'

/** Page d'accueil : l'état de la caisse et ce qui attend une action */
export default function Bureau() {
  const { user, a } = useAuth()
  const c = useCaisseActive()
  const aValider = useDonnees<Page<Journee>>(a('responsable', 'admin', 'comptable') ? `/journees${qs({ statut: 'cloturee' })}` : null)
  const synchros = useDonnees<Synchro[]>(a('admin') ? '/synchro' : null)
  useActualisation(() => {
    c.recharger()
    aValider.recharger()
    synchros.recharger()
  })

  const j = c.etat?.journee
  const derniereSynchro = synchros.donnees?.[0]

  return (
    <Fenetre titre="Bureau" icone="bureau" complement={user ? `Bonjour ${user.nom}` : undefined}>
      <div className="bureau">
        <div className="tuile">
          {c.choixPossible && c.caisses.length > 1 ? (
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              Caisse
              <select
                value={c.caisseId ?? ''}
                onChange={(e) => c.setCaisseId(Number(e.target.value))}
                style={{ fontSize: 13, fontWeight: 'normal' }}
              >
                {c.caisses.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.sageCaNo} — {x.intitule}
                  </option>
                ))}
              </select>
            </h3>
          ) : (
            <h3>Ma caisse</h3>
          )}
          {c.etat ? (
            <>
              <div>
                {c.etat.caisse.sageCaNo} — {c.etat.caisse.intitule}
              </div>
              <div style={{ margin: '6px 0' }}>
                {j ? <Statut code="ouverte" libelle={`Ouverte depuis ${dateHeure(j.ouverteLe)}`} /> : <Statut code="cloturee" libelle="Fermée" />}
              </div>
              {j && c.etat.solde ? (
                <>
                  <div className="aide">Espèces théoriques en caisse</div>
                  <div className="chiffre">{montant(c.etat.solde.theoriqueEspeces)} FCFA</div>
                </>
              ) : null}
              <p style={{ marginBottom: 0 }}>
                {j ? (
                  <>
                    <Link href="/caisse/reglements-clients">Saisir un règlement</Link> ·{' '}
                    <Link href="/caisse/mouvements">Mouvement</Link> · <Link href="/caisse/fermeture">Fermer la caisse</Link>
                  </>
                ) : a('caissier', 'responsable', 'admin') ? (
                  <Link href="/caisse/ouverture">Ouvrir la caisse</Link>
                ) : null}
              </p>
            </>
          ) : (
            <div className="aide">{c.erreur ?? 'Chargement…'}</div>
          )}
        </div>

        {aValider.donnees ? (
          <div className="tuile">
            <h3>Journées à valider</h3>
            <div className="chiffre">{aValider.donnees.meta.total}</div>
            <ul style={{ paddingLeft: 18, margin: '6px 0' }}>
              {aValider.donnees.data.slice(0, 5).map((x) => (
                <li key={x.id}>
                  {date(x.date, true)} — caisse {x.caisse?.sageCaNo}{' '}
                  {x.ecart ? <span className="negatif">(écart {montant(x.ecart)})</span> : null}
                </li>
              ))}
            </ul>
            <Link href="/traitement/journees">Contrôler et valider</Link>
          </div>
        ) : null}

        {c.etat?.derniereJournee && !j ? (
          <div className="tuile">
            <h3>Dernière journée</h3>
            <div>
              {date(c.etat.derniereJournee.date, true)}{' '}
              <Statut code={c.etat.derniereJournee.statut} libelle={STATUTS_JOURNEE[c.etat.derniereJournee.statut]} />
            </div>
            <div className="aide" style={{ marginTop: 6 }}>
              Fond repris à la prochaine ouverture
            </div>
            <div className="chiffre">{montant(c.etat.fondRepris)} FCFA</div>
          </div>
        ) : null}

        {a('admin') ? (
          <div className="tuile">
            <h3>Référentiels Sage</h3>
            {derniereSynchro ? (
              <>
                <div>
                  Dernière synchronisation : {dateHeure(derniereSynchro.debut)}{' '}
                  <Statut
                    code={derniereSynchro.statut === 'reussi' ? 'validee' : 'brouillon'}
                    libelle={derniereSynchro.statut === 'reussi' ? 'Réussie' : derniereSynchro.statut === 'echec' ? 'Échec' : 'En cours'}
                  />
                </div>
              </>
            ) : (
              <div className="aide">Aucune synchronisation pour l&apos;instant.</div>
            )}
            <p style={{ marginBottom: 0 }}>
              <Link href="/admin/synchronisation">Synchroniser maintenant</Link>
            </p>
          </div>
        ) : null}
      </div>
    </Fenetre>
  )
}
