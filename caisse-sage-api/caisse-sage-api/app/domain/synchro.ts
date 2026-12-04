/*
| Comparaison pure entre ce qui est dans l'application et ce qui est lu dans Sage.
| Rien n'est jamais supprimé : un élément absent de Sage est désactivé,
| pour que les anciennes opérations gardent leur tiers, leur compte, etc.
*/

export interface PlanSynchro<T> {
  aCreer: T[]
  aModifier: { id: number; valeurs: Partial<T> }[]
  aDesactiver: number[]
}

/**
 * @param existants  lignes de l'application : clé Sage → { id, valeurs actuelles }
 * @param lus        lignes lues dans Sage, déjà converties au format de l'application
 * @param cle        fonction qui donne la clé Sage d'une ligne lue
 */
export function planifierSynchro<T extends Record<string, unknown>>(
  existants: Map<string, { id: number; valeurs: T }>,
  lus: T[],
  cle: (l: T) => string
): PlanSynchro<T> {
  const plan: PlanSynchro<T> = { aCreer: [], aModifier: [], aDesactiver: [] }
  const vus = new Set<string>()

  for (const l of lus) {
    const k = cle(l)
    if (vus.has(k)) continue // doublon côté Sage : on garde la première ligne
    vus.add(k)
    const e = existants.get(k)
    if (!e) {
      plan.aCreer.push(l)
      continue
    }
    const diff: Partial<T> = {}
    for (const [champ, v] of Object.entries(l)) {
      if (e.valeurs[champ] !== v) (diff as Record<string, unknown>)[champ] = v
    }
    if (Object.keys(diff).length) plan.aModifier.push({ id: e.id, valeurs: diff })
  }

  for (const [k, e] of existants) {
    if (!vus.has(k) && e.valeurs.actif !== false) plan.aDesactiver.push(e.id)
  }
  return plan
}

/** Nettoie un texte Sage (espaces de fin des colonnes char) */
export function texte(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v == null ? '' : String(v)
}

/** Texte vide → null */
export function texteOuNull(v: unknown): string | null {
  const t = texte(v)
  return t === '' ? null : t
}

/** Devine si un mode de règlement est des espèces, d'après son intitulé (réglable ensuite) */
export function ressembleAEspeces(intitule: string): boolean {
  const t = intitule
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
  return /\besp/.test(t) || /\bcash\b/.test(t) || /numeraire/.test(t)
}
