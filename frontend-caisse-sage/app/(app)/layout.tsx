import type { ReactNode } from 'react'
import { Coque } from '@/components/sage/Coque'

export default function LayoutApplication({ children }: { children: ReactNode }) {
  return <Coque>{children}</Coque>
}
