/** Word file builder, shared by the Node server and the Worker. */
import {
  AlignmentType, BorderStyle, Document, Footer, HeadingLevel, LevelFormat, Packer, PageNumber,
  Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from 'docx';
import type { DocumentSpec } from './documentSpec.ts';

/* ============================== DOCX ============================== */

const A4_CONTENT_DXA = 9026; // A4 width 11906 minus 1-inch margins
const FONT = 'Arial';

/** Column widths from content length; every column gets a sensible share; the sum is exactly `total`. */
export function columnShares(headers: string[], rows: string[][], total: number): number[] {
  const weights = headers.map((h, c) => {
    const lens = [h.length, ...rows.slice(0, 40).map((r) => (r[c] || '').length)];
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    return Math.min(40, Math.max(8, Math.round(avg)));
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => Math.floor((total * w) / sum));
  widths[widths.length - 1] += total - widths.reduce((a, b) => a + b, 0);
  return widths;
}

const lines = (text: string, bold = false, size?: number): TextRun[] =>
  text.split('\n').map((line, i) => new TextRun({ text: line, bold, size, break: i > 0 ? 1 : undefined }));

export async function buildDocx(spec: DocumentSpec): Promise<Buffer> {
  const numberedRefs: string[] = [];
  const children: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: spec.title })] }),
  ];
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'B0B8C4' };
  const borders = { top: border, bottom: border, left: border, right: border };

  for (const b of spec.blocks) {
    if (b.type === 'heading') {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: b.text })] }));
    } else if (b.type === 'paragraph') {
      children.push(new Paragraph({ spacing: { after: 140, line: 300 }, children: lines(b.text) }));
    } else if (b.type === 'bullets') {
      for (const it of b.items) children.push(new Paragraph({ numbering: { reference: 'bullets', level: 0 }, spacing: { after: 60 }, children: lines(it) }));
      children.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
    } else if (b.type === 'numbered') {
      const ref = `num-${numberedRefs.length}`;
      numberedRefs.push(ref);
      for (const it of b.items) children.push(new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 60 }, children: lines(it) }));
      children.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
    } else if (b.type === 'table') {
      const widths = columnShares(b.headers, b.rows, A4_CONTENT_DXA);
      const cell = (text: string, w: number, header: boolean) => new TableCell({
        width: { size: w, type: WidthType.DXA },
        borders,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        shading: header ? { fill: 'E8EEF4', type: ShadingType.CLEAR, color: 'auto' } : undefined,
        children: [new Paragraph({ children: lines(text, header, 20) })],
      });
      children.push(new Table({
        width: { size: A4_CONTENT_DXA, type: WidthType.DXA },
        columnWidths: widths,
        rows: [
          new TableRow({ tableHeader: true, cantSplit: true, children: b.headers.map((h, i) => cell(h, widths[i], true)) }),
          ...b.rows.map((r) => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, widths[i], false)) })),
        ],
      }));
      children.push(new Paragraph({ spacing: { after: 160 }, children: [] }));
    }
  }

  const levelFor = (format: (typeof LevelFormat)[keyof typeof LevelFormat], text: string) => ({
    level: 0, format, text, alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 720, hanging: 360 } } },
  });

  const doc = new Document({
    creator: 'BiForge',
    title: spec.title,
    styles: {
      default: { document: { run: { font: FONT, size: 22 } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { font: FONT, size: 38, bold: true, color: '10263D' }, paragraph: { spacing: { after: 240 } } },
        { id: 'Heading1', name: 'heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { font: FONT, size: 28, bold: true, color: '1F3A5F' }, paragraph: { spacing: { before: 280, after: 120 }, outlineLevel: 0, keepNext: true } },
      ],
    },
    numbering: {
      config: [
        { reference: 'bullets', levels: [levelFor(LevelFormat.BULLET, '•')] },
        ...numberedRefs.map((reference) => ({ reference, levels: [levelFor(LevelFormat.DECIMAL, '%1.')] })),
      ],
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '7F93AA' })] })] }) },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}
