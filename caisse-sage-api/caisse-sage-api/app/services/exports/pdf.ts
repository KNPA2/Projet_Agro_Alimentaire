/*
| Impression PDF des rapports, avec pdf-lib (sans navigateur).
| Mise en page proche des états Sage : entête société / titre, ligne de titres
| de colonnes grisée, sections par journée, totaux en gras, pagination.
*/
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { formatMontant, type Cellule, type DocumentTabulaire } from '#domain/rapports'

const MARGE = 28
const HAUT_LIGNE = 12
const TAILLE = 7.5
const GRIS = rgb(0.83, 0.82, 0.78) // D4D0C8, le gris des fenêtres Sage
const TRAIT = rgb(0.5, 0.5, 0.5)

/** Remplace ce que les polices standard (WinAnsi) ne savent pas écrire */
function nettoyeur(font: PDFFont) {
  const cache = new Map<string, string>()
  return (texte: string) =>
    [...texte.replace(/[   ]/g, ' ').replace(/[\r\n\t]+/g, ' ')]
      .map((ch) => {
        if (!cache.has(ch)) {
          try {
            font.encodeText(ch)
            cache.set(ch, ch)
          } catch {
            cache.set(ch, '?')
          }
        }
        return cache.get(ch)!
      })
      .join('')
}

function couper(texte: string, font: PDFFont, taille: number, largeur: number): string {
  if (font.widthOfTextAtSize(texte, taille) <= largeur) return texte
  let t = texte
  while (t.length > 1 && font.widthOfTextAtSize(t + '…', taille) > largeur) t = t.slice(0, -1)
  return t + '…'
}

export async function documentPdf(doc: DocumentTabulaire, imprimeLe: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.setTitle(doc.titre)
  pdf.setProducer('caisse-sage-api')
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const gras = await pdf.embedFont(StandardFonts.HelveticaBold)
  const italique = await pdf.embedFont(StandardFonts.HelveticaOblique)
  const propre = nettoyeur(normal)

  const [L, H] = doc.paysage ? [842, 595] : [595, 842]
  const utile = L - 2 * MARGE
  const totalLargeurs = doc.colonnes.reduce((s, c) => s + c.largeur, 0)
  const largeurs = doc.colonnes.map((c) => (c.largeur / totalLargeurs) * utile)
  const xs = largeurs.reduce<number[]>((acc, w, i) => [...acc, i === 0 ? MARGE : acc[i - 1] + largeurs[i - 1]], [])

  const pages: PDFPage[] = []
  let page!: PDFPage
  let y = 0

  const texte = (p: PDFPage, t: string, x: number, yy: number, f: PDFFont, taille = TAILLE) =>
    p.drawText(propre(t), { x, y: yy, size: taille, font: f, color: rgb(0, 0, 0) })

  const ligneTitres = () => {
    page.drawRectangle({ x: MARGE, y: y - 3, width: utile, height: HAUT_LIGNE, color: GRIS })
    doc.colonnes.forEach((c, i) => cellule(c.titre, i, gras))
    y -= HAUT_LIGNE + 2
  }

  const nouvellePage = () => {
    page = pdf.addPage([L, H])
    pages.push(page)
    y = H - MARGE
    texte(page, doc.titre, MARGE, y - 10, gras, 13)
    texte(page, doc.sousTitre, MARGE, y - 24, normal, 8.5)
    y -= 40
    page.drawLine({ start: { x: MARGE, y: y + 6 }, end: { x: L - MARGE, y: y + 6 }, thickness: 0.6, color: TRAIT })
    y -= 6
    ligneTitres()
  }

  const cellule = (v: Cellule, i: number, f: PDFFont) => {
    if (v === null || v === undefined || v === '') return
    const col = doc.colonnes[i]
    const brut = typeof v === 'number' && col.montant ? formatMontant(v) : String(v)
    const t = couper(propre(brut), f, TAILLE, largeurs[i] - 4)
    const w = f.widthOfTextAtSize(t, TAILLE)
    const x =
      col.align === 'droite' ? xs[i] + largeurs[i] - 2 - w : col.align === 'centre' ? xs[i] + (largeurs[i] - w) / 2 : xs[i] + 2
    page.drawText(t, { x, y, size: TAILLE, font: f })
  }

  const place = (n: number) => {
    if (y - n * HAUT_LIGNE < MARGE + 14) nouvellePage()
  }

  nouvellePage()
  for (const b of doc.blocs) {
    if (b.titre) {
      place(3)
      y -= 4
      texte(page, b.titre, MARGE, y, gras, 8.5)
      y -= HAUT_LIGNE
    }
    b.lignes.forEach((l, n) => {
      place(1)
      if (n % 2 === 1) page.drawRectangle({ x: MARGE, y: y - 3, width: utile, height: HAUT_LIGNE, color: rgb(0.96, 0.96, 0.94) })
      l.forEach((v, i) => cellule(v, i, normal))
      y -= HAUT_LIGNE
    })
    for (const l of b.pied ?? []) {
      place(1)
      page.drawLine({ start: { x: MARGE, y: y + 9 }, end: { x: L - MARGE, y: y + 9 }, thickness: 0.5, color: TRAIT })
      l.forEach((v, i) => cellule(v, i, gras))
      y -= HAUT_LIGNE
    }
    for (const n of b.notes ?? []) {
      place(1)
      texte(page, couper(propre(n), italique, TAILLE, utile), MARGE + 2, y, italique)
      y -= HAUT_LIGNE
    }
    y -= 6
  }
  if (doc.resume?.length) {
    place(doc.resume.length + 1)
    page.drawLine({ start: { x: MARGE, y: y + 9 }, end: { x: L - MARGE, y: y + 9 }, thickness: 0.8, color: TRAIT })
    for (const r of doc.resume) {
      texte(page, r, MARGE + 2, y, gras, 8.5)
      y -= HAUT_LIGNE
    }
  }

  pages.forEach((p, i) => {
    const pied = `Imprimé le ${imprimeLe} — Page ${i + 1} / ${pages.length}`
    const w = normal.widthOfTextAtSize(propre(pied), 7)
    texte(p, pied, L - MARGE - w, MARGE - 10, normal, 7)
  })

  return pdf.save()
}
