import type { Nature, Role, StatutJournee, StatutOperation } from './types'

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

/** 1234567 → « 1 234 567 » (montants en FCFA, sans décimales, comme dans Sage) */
export function montant(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return ''
  return nf.format(v).replace(/ | /g, ' ')
}

/** Lit un montant saisi (« 15 000 », « 15000 ») ; null si invalide */
export function lireMontant(s: string): number | null {
  const n = Number(s.replace(/[\s  ]/g, ''))
  return Number.isFinite(n) ? n : null
}

/** « 2026-11-30 » ou ISO complet → « 30/11/26 » (format court de Sage) */
export function date(v: string | null | undefined, longue = false): string {
  if (!v) return ''
  const d = new Date(v.length === 10 ? `${v}T00:00:00` : v)
  if (Number.isNaN(d.getTime())) return v
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: longue ? 'numeric' : '2-digit' })
}

export function heure(v: string | null | undefined): string {
  if (!v) return ''
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function dateHeure(v: string | null | undefined): string {
  return v ? `${date(v)} ${heure(v)}` : ''
}

export const NATURES: Record<Nature, string> = {
  reglement_client: 'Règlement client',
  reglement_fournisseur: 'Règlement fournisseur',
  entree: 'Entrée',
  sortie: 'Sortie',
}

export const STATUTS_OPERATION: Record<StatutOperation, string> = {
  brouillon: 'Brouillon',
  validee: 'Validée',
  transferee: 'Transférée',
  comptabilisee: 'Comptabilisée',
}

export const STATUTS_JOURNEE: Record<StatutJournee, string> = {
  ouverte: 'Ouverte',
  cloturee: 'Clôturée',
  validee: 'Validée',
}

export const ROLES: Record<Role, string> = {
  caissier: 'Caissier',
  responsable: 'Responsable',
  comptable: 'Comptable',
  admin: 'Administrateur',
}

export function aujourdhuiIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
