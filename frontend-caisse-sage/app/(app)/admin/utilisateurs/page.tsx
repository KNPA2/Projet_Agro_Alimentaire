'use client'

import { useState } from 'react'
import { api } from '@/lib/api'
import { useDonnees } from '@/lib/useDonnees'
import { ROLES, dateHeure } from '@/lib/format'
import type { Caisse, Collaborateur, Role, Utilisateur } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { Dialogue } from '@/components/sage/Dialogue'
import { Icone } from '@/components/sage/Icone'
import { useActualisation } from '@/components/sage/Coque'

export default function Utilisateurs() {
  const liste = useDonnees<Utilisateur[]>('/utilisateurs')
  const { donnees: caisses } = useDonnees<Caisse[]>('/caisses')
  const { donnees: collaborateurs } = useDonnees<Collaborateur[]>('/collaborateurs')
  const [selection, setSelection] = useState<Utilisateur | null>(null)
  const [fiche, setFiche] = useState<{ u: Utilisateur | null } | null>(null)
  useActualisation(liste.recharger)

  return (
    <Fenetre
      titre="Utilisateurs"
      icone="admin"
      pied={
        <>
          <button type="button" className="btn" onClick={() => setFiche({ u: null })}>
            <Icone nom="nouveau" /> Nouveau
          </button>
          <button type="button" className="btn" disabled={!selection} onClick={() => selection && setFiche({ u: selection })}>
            <Icone nom="ouvrir" /> Ouvrir
          </button>
        </>
      }
    >
      {liste.erreur ? <Bandeau type="erreur">{liste.erreur}</Bandeau> : null}
      <Grille
        colonnes={[
          { cle: 'login', titre: 'Identifiant', largeur: 130 },
          { cle: 'nom', titre: 'Nom', largeur: 200 },
          { cle: 'role', titre: 'Rôle', largeur: 120, rendu: (u) => ROLES[u.role] },
          { cle: 'caisse', titre: 'Caisse', largeur: 180, rendu: (u) => (u.caisse ? `${u.caisse.sageCaNo} — ${u.caisse.intitule}` : '') },
          { cle: 'actif', titre: 'Actif', largeur: 60, align: 'centre', rendu: (u) => (u.actif ? 'Oui' : 'Non') },
          { cle: 'derniereConnexion', titre: 'Dernière connexion', largeur: 140, rendu: (u) => dateHeure(u.derniereConnexion) },
        ]}
        lignes={liste.donnees ?? []}
        chargement={liste.chargement}
        selection={selection?.id ?? null}
        surSelection={setSelection}
        surOuverture={(u) => setFiche({ u })}
        classeLigne={(u) => (u.actif ? undefined : 'annulee')}
      />
      {fiche ? (
        <FicheUtilisateur
          u={fiche.u}
          caisses={caisses ?? []}
          collaborateurs={collaborateurs ?? []}
          surFermer={() => setFiche(null)}
          surEnregistre={async () => {
            setFiche(null)
            await liste.recharger()
          }}
        />
      ) : null}
    </Fenetre>
  )
}

function FicheUtilisateur({
  u,
  caisses,
  collaborateurs,
  surFermer,
  surEnregistre,
}: {
  u: Utilisateur | null
  caisses: Caisse[]
  collaborateurs: Collaborateur[]
  surFermer: () => void
  surEnregistre: () => void
}) {
  const [login, setLogin] = useState(u?.login ?? '')
  const [nom, setNom] = useState(u?.nom ?? '')
  const [role, setRole] = useState<Role>(u?.role ?? 'caissier')
  const [caisseId, setCaisseId] = useState<number | ''>(u?.caisseId ?? '')
  const [collaborateurId, setCollaborateurId] = useState<number | ''>(u?.collaborateurId ?? '')
  const [password, setPassword] = useState('')
  const [actif, setActif] = useState(u?.actif ?? true)
  const [erreur, setErreur] = useState<string | null>(null)

  async function enregistrer() {
    setErreur(null)
    if (role === 'caissier' && !caisseId) return setErreur('Un caissier doit être rattaché à une caisse.')
    if (!u && password.length < 8) return setErreur('Mot de passe : 8 caractères au moins.')
    const corps: Record<string, unknown> = {
      nom,
      role,
      caisseId: caisseId || null,
      collaborateurId: collaborateurId || null,
    }
    if (password) corps.password = password
    try {
      if (u) await api.put(`/utilisateurs/${u.id}`, { ...corps, actif })
      else await api.post('/utilisateurs', { ...corps, login })
      surEnregistre()
    } catch (e) {
      setErreur((e as Error).message)
    }
  }

  return (
    <Dialogue
      titre={u ? `Utilisateur ${u.login}` : 'Nouvel utilisateur'}
      largeur={480}
      surFermer={surFermer}
      surValider={enregistrer}
      pied={
        <>
          <button type="button" className="btn defaut" onClick={enregistrer}>
            Enregistrer
          </button>
          <button type="button" className="btn" onClick={surFermer}>
            Annuler
          </button>
        </>
      }
    >
      <div className="formulaire">
        <label htmlFor="u-login" className="obligatoire">
          Identifiant
        </label>
        <input id="u-login" value={login} readOnly={Boolean(u)} onChange={(e) => setLogin(e.target.value.toLowerCase())} />
        <label htmlFor="u-nom" className="obligatoire">
          Nom
        </label>
        <input id="u-nom" value={nom} onChange={(e) => setNom(e.target.value)} />
        <label htmlFor="u-role">Rôle</label>
        <select id="u-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {(Object.keys(ROLES) as Role[]).map((r) => (
            <option key={r} value={r}>
              {ROLES[r]}
            </option>
          ))}
        </select>
        <label htmlFor="u-caisse" className={role === 'caissier' ? 'obligatoire' : undefined}>
          Caisse
        </label>
        <select id="u-caisse" value={caisseId} onChange={(e) => setCaisseId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">—</option>
          {caisses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.sageCaNo} — {c.intitule}
            </option>
          ))}
        </select>
        <label htmlFor="u-collab">Caissier Sage</label>
        <select id="u-collab" value={collaborateurId} onChange={(e) => setCollaborateurId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">—</option>
          {collaborateurs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.sageCoNo} — {c.nom} {c.prenom ?? ''}
            </option>
          ))}
        </select>
        <label htmlFor="u-mdp" className={u ? undefined : 'obligatoire'}>
          {u ? 'Nouveau mot de passe' : 'Mot de passe'}
        </label>
        <input id="u-mdp" type="password" value={password} placeholder={u ? 'Laisser vide pour ne pas changer' : ''} onChange={(e) => setPassword(e.target.value)} />
        {u ? (
          <>
            <span>État</span>
            <label className="ligne-champ">
              <input type="checkbox" checked={actif} onChange={(e) => setActif(e.target.checked)} /> Compte actif
            </label>
          </>
        ) : null}
      </div>
      <p className="aide">« Caissier Sage » relie ce compte au collaborateur Sage (CO_NoCaissier) utilisé au transfert.</p>
      {erreur ? <Bandeau type="erreur">{erreur}</Bandeau> : null}
    </Dialogue>
  )
}
