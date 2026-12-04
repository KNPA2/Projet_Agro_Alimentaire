/*
| Écriture d'un classeur Excel (.xlsx) sans dépendance : le format est un zip
| de quelques fichiers XML. On n'écrit que ce dont les rapports ont besoin :
| une feuille, des largeurs de colonnes, du gras, un format « # ##0 ».
*/
import { deflateRawSync } from 'node:zlib'
import type { Cellule, DocumentTabulaire } from '#domain/rapports'

/* ------------------------------------------------------------------ */
/* Zip minimal                                                          */
/* ------------------------------------------------------------------ */

const TABLE_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = TABLE_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function zip(fichiers: { nom: string; contenu: string | Buffer }[]): Buffer {
  const morceaux: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const f of fichiers) {
    const nom = Buffer.from(f.nom, 'utf8')
    const brut = Buffer.isBuffer(f.contenu) ? f.contenu : Buffer.from(f.contenu, 'utf8')
    const comprime = deflateRawSync(brut)
    const crc = crc32(brut)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version
    local.writeUInt16LE(0x0800, 6) // noms en UTF-8
    local.writeUInt16LE(8, 8) // deflate
    local.writeUInt16LE(0, 10) // heure
    local.writeUInt16LE(0x21, 12) // date (1980-01-01)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(comprime.length, 18)
    local.writeUInt32LE(brut.length, 22)
    local.writeUInt16LE(nom.length, 26)
    local.writeUInt16LE(0, 28)
    morceaux.push(local, nom, comprime)

    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(20, 4)
    c.writeUInt16LE(20, 6)
    c.writeUInt16LE(0x0800, 8)
    c.writeUInt16LE(8, 10)
    c.writeUInt16LE(0, 12)
    c.writeUInt16LE(0x21, 14)
    c.writeUInt32LE(crc, 16)
    c.writeUInt32LE(comprime.length, 20)
    c.writeUInt32LE(brut.length, 24)
    c.writeUInt16LE(nom.length, 28)
    c.writeUInt32LE(offset, 42)
    central.push(c, nom)

    offset += local.length + nom.length + comprime.length
  }
  const dir = Buffer.concat(central)
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(0x06054b50, 0)
  fin.writeUInt16LE(fichiers.length, 8)
  fin.writeUInt16LE(fichiers.length, 10)
  fin.writeUInt32LE(dir.length, 12)
  fin.writeUInt32LE(offset, 16)
  return Buffer.concat([...morceaux, dir, fin])
}

/* ------------------------------------------------------------------ */
/* Classeur                                                             */
/* ------------------------------------------------------------------ */

const echapper = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // caractères de contrôle interdits en XML
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')

function nomColonne(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/** Index des styles déclarés dans styles.xml */
const S = { normal: 0, gras: 1, entete: 2, montant: 3, montantGras: 4, titre: 5, italique: 6 }

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="4">
<font><sz val="10"/><name val="Arial"/></font>
<font><b/><sz val="10"/><name val="Arial"/></font>
<font><b/><sz val="14"/><name val="Arial"/></font>
<font><i/><sz val="9"/><color rgb="FF555555"/><name val="Arial"/></font>
</fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFD4D0C8"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top/><bottom style="thin"><color rgb="FF808080"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

type Ligne = { cellules: Cellule[]; gras?: boolean; style?: number; montants?: boolean[] }

function feuilleXml(lignes: Ligne[], largeurs: number[], ligneFigee: number): string {
  const cols = largeurs.map((l, i) => `<col min="${i + 1}" max="${i + 1}" width="${l}" customWidth="1"/>`).join('')
  const rows = lignes
    .map((l, r) => {
      const cells = l.cellules
        .map((v, c) => {
          if (v === null || v === undefined || v === '') return ''
          const ref = `${nomColonne(c)}${r + 1}`
          if (typeof v === 'number') {
            const st = l.style ?? (l.montants?.[c] ? (l.gras ? S.montantGras : S.montant) : l.gras ? S.gras : S.normal)
            return `<c r="${ref}" s="${st}"><v>${v}</v></c>`
          }
          const st = l.style ?? (l.gras ? S.gras : S.normal)
          return `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${echapper(v)}</t></is></c>`
        })
        .join('')
      return `<row r="${r + 1}">${cells}</row>`
    })
    .join('')
  const figer = ligneFigee
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${ligneFigee}" topLeftCell="A${ligneFigee + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${figer}<cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`
}

/** Construit le classeur d'un rapport : une feuille, entête figée */
export function classeurXlsx(doc: DocumentTabulaire, nomFeuille = 'Rapport'): Buffer {
  const montants = doc.colonnes.map((c) => Boolean(c.montant))
  const lignes: Ligne[] = [
    { cellules: [doc.titre], style: S.titre },
    { cellules: [doc.sousTitre], style: S.italique },
    { cellules: [] },
    { cellules: doc.colonnes.map((c) => c.titre), style: S.entete },
  ]
  for (const b of doc.blocs) {
    if (b.titre) lignes.push({ cellules: [b.titre], gras: true })
    for (const l of b.lignes) lignes.push({ cellules: l, montants })
    for (const l of b.pied ?? []) lignes.push({ cellules: l, montants, gras: true })
    for (const n of b.notes ?? []) lignes.push({ cellules: [n], style: S.italique })
    if (b.titre || b.notes?.length) lignes.push({ cellules: [] })
  }
  for (const r of doc.resume ?? []) lignes.push({ cellules: [r], gras: true })

  const largeurs = doc.colonnes.map((c) => Math.max(c.largeur, c.titre.length + 2))
  const feuille = nomFeuille.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)

  return zip([
    {
      nom: '[Content_Types].xml',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,
    },
    {
      nom: '_rels/.rels',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      nom: 'xl/workbook.xml',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${echapper(feuille)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      nom: 'xl/_rels/workbook.xml.rels',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    { nom: 'xl/styles.xml', contenu: STYLES },
    { nom: 'xl/worksheets/sheet1.xml', contenu: feuilleXml(lignes, largeurs, 4) },
  ])
}
