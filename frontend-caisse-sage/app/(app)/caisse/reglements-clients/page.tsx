'use client'

import { EcranOperations } from '@/components/ecrans/EcranOperations'

export default function ReglementsClients() {
  return <EcranOperations titre="Saisie des règlements clients" icone="entree" natures={['reglement_client']} />
}
