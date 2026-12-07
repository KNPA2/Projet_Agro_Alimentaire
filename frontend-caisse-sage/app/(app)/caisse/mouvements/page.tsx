'use client'

import { EcranOperations } from '@/components/ecrans/EcranOperations'

export default function Mouvements() {
  return <EcranOperations titre="Mouvements de caisse" icone="caisse" natures={['entree', 'sortie']} />
}
