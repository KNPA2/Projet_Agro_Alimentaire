'use client'

import { useState } from 'react'
import { qs } from '@/lib/api'
import { useDonnees } from '@/lib/useDonnees'
import { dateHeure } from '@/lib/format'
import type { LigneAudit, Page, Poste } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { Dialogue } from '@/components/sage/Dialogue'
import { useActualisation } from '@/components/sage/Coque'

const ACTIONS: Record<string, string> = {
  connexion: 'Connexion',
  connexion_refusee: 'Connexion refusée',
  deconnexion: 'Déconnexion',
  mot_de_passe_change: 'Mot de passe changé',
  utilisateur_cree: 'Utilisateur créé',
  utilisateur_modifie: 'Utilisateur modifié',
  journee_ouverte: 'Ouverture de caisse',
  journee_cloturee: 'Clôture de caisse',
  journee_rouverte: 'Réouverture de journée',
  journee_validee: 'Validation de journée',
  operation_creee: 'Opération saisie',
  operation_modifiee: 'Opération modifiée',
  operation_annulee: 'Opération annulée',
  mode_reglement_modifie: 'Mode de règlement modifié',
  synchro_referentiels: 'Synchronisation Sage',
  connexion_poste_refuse: 'Connexion refusée (poste bloqué)',
  poste_renomme: 'Poste renommé',
  poste_autorise: 'Poste autorisé',
  poste_bloque: 'Poste bloqué',
  'operation.transferee': 'Opération transférée vers Sage',
  'operation.rattachee': 'Opération rattachée à Sage',
  'transfert.lot': 'Transfert vers Sage',
  rapprochement: 'Rapprochement Sage',
}

/** Poste demandé dans l'adresse (?posteId=), depuis l'écran Postes de travail */
function posteDansAdresse(): number | '' {
  if (typeof window === 'undefined') return ''
  const q = new URLSearchParams(window.location.search || window.location.hash.split('?')[1] || '')
  const n = Number(q.get('posteId'))
  return n > 0 ? n : ''
}

export default function Audit() {
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [entite, setEntite] = useState('')
  const [posteId, setPosteId] = useState<number | ''>(posteDansAdresse)
  const [page, setPage] = useState(1)
  const { donnees: postes } = useDonnees<{ postes: Poste[] }>('/postes')
  const [detail, setDetail] = useState<LigneAudit | null>(null)
  const [selection, setSelection] = useState<LigneAudit | null>(null)
  const liste = useDonnees<Page<LigneAudit>>(`/audit${qs({ du, au, entite, posteId, page })}`)
  useActualisation(liste.recharger)
  const meta = liste.donnees?.meta

  return (
    <Fenetre
      titre="Journal d'audit"
      icone="verrou"
      complement={meta ? `${meta.total} ligne(s)` : undefined}
      pied={
        <>
          <button type="button" className="btn" disabled={!selection} onClick={() => setDetail(selection)}>
            Détail
          </button>
          <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            ◄ Précédent
          </button>
          <span>{meta ? `Page ${meta.currentPage} / ${Math.max(meta.lastPage, 1)}` : ''}</span>
          <button type="button" className="btn" disabled={!meta || page >= meta.lastPage} onClick={() => setPage((p) => p + 1)}>
            Suivant ►
          </button>
        </>
      }
    >
      <div className="entete-saisie">
        <label className="ligne-champ">
          Du <input type="date" value={du} onChange={(e) => { setDu(e.target.value); setPage(1) }} />
        </label>
        <label className="ligne-champ">
          Au <input type="date" value={au} onChange={(e) => { setAu(e.target.value); setPage(1) }} />
        </label>
        <label className="ligne-champ">
          Objet
          <select value={entite} onChange={(e) => { setEntite(e.target.value); setPage(1) }}>
            <option value="">Tous</option>
            <option value="journee">Journées</option>
            <option value="operation">Opérations</option>
            <option value="user">Utilisateurs</option>
            <option value="mode_reglement">Modes de règlement</option>
            <option value="sync_run">Synchronisations</option>
            <option value="poste">Postes de travail</option>
            <option value="transfert">Transferts vers Sage</option>
          </select>
        </label>
        <label className="ligne-champ">
          Poste
          <select value={posteId} onChange={(e) => { setPosteId(e.target.value ? Number(e.target.value) : ''); setPage(1) }}>
            <option value="">Tous</option>
            {(postes?.postes ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.libelle}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Bandeau>Le journal d&apos;audit ne peut être ni modifié ni effacé, même par un administrateur.</Bandeau>
      {liste.erreur ? <Bandeau type="erreur">{liste.erreur}</Bandeau> : null}
      <Grille
        colonnes={[
          { cle: 'createdAt', titre: 'Date et heure', largeur: 130, rendu: (l) => dateHeure(l.createdAt) },
          { cle: 'user', titre: 'Utilisateur', largeur: 150, rendu: (l) => l.user?.nom ?? '—' },
          { cle: 'action', titre: 'Action', largeur: 190, rendu: (l) => ACTIONS[l.action] ?? l.action },
          { cle: 'entite', titre: 'Objet', largeur: 110 },
          { cle: 'entiteId', titre: 'N°', largeur: 60, align: 'droite', rendu: (l) => (l.entiteId ? String(l.entiteId) : '') },
          { cle: 'poste', titre: 'Poste de travail', largeur: 170, rendu: (l) => l.poste?.libelle ?? '—' },
          { cle: 'ip', titre: 'Adresse IP', largeur: 110, rendu: (l) => l.ip ?? '' },
        ]}
        lignes={liste.donnees?.data ?? []}
        chargement={liste.chargement}
        selection={selection?.id ?? null}
        surSelection={setSelection}
        surOuverture={setDetail}
      />
      {detail ? (
        <Dialogue
          titre={`${ACTIONS[detail.action] ?? detail.action} — ${dateHeure(detail.createdAt)}`}
          largeur={760}
          surFermer={() => setDetail(null)}
          pied={
            <button type="button" className="btn defaut" onClick={() => setDetail(null)}>
              Fermer
            </button>
          }
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {(['avant', 'apres'] as const).map((k) => (
              <fieldset key={k} className="cadre">
                <legend>{k === 'avant' ? 'Avant' : 'Après'}</legend>
                <pre style={{ margin: 0, maxHeight: 360, overflow: 'auto', fontSize: 11, background: '#fff', padding: 6 }}>
                  {detail[k] ? JSON.stringify(detail[k], null, 2) : '—'}
                </pre>
              </fieldset>
            ))}
          </div>
        </Dialogue>
      ) : null}
    </Fenetre>
  )
}
