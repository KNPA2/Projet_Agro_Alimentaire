import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import { AuthProvider } from '@/lib/auth'
import { MessagesProvider } from '@/components/sage/Dialogue'

export const metadata: Metadata = {
  title: 'Caisse connectée',
  description: 'Application de caisse connectée à Sage 100c',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <AuthProvider>
          <MessagesProvider>{children}</MessagesProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
