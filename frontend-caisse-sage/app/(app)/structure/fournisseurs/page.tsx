'use client'

import type { Tiers } from '@/lib/types'
import { EcranReferentiel } from '@/components/ecrans/EcranReferentiel'

export default function Fournisseurs() {
  return (
    <EcranReferentiel<Tiers>
      titre="Fournisseurs"
      icone="admin"
      chemin="/tiers"
      filtres={{ type: 'fournisseur' }}
      colonnes={[
        { cle: 'sageCtNum', titre: 'N° compte tiers', largeur: 140 },
        { cle: 'intitule', titre: 'Intitulé', largeur: 320 },
        { cle: 'compteCollectif', titre: 'Compte collectif', largeur: 130, rendu: (t) => t.compteCollectif ?? '' },
        { cle: 'actif', titre: 'Sommeil', largeur: 80, align: 'centre', rendu: (t) => (t.actif ? '' : 'Oui') },
      ]}
    />
  )
}
