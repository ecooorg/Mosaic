/** PDF layout, shared by the Node server and the Worker. */
import { columnShares } from './documentDocx.ts';
import type { DocumentSpec } from './documentSpec.ts';

/** The PDF layout. The host supplies the pdfkit constructor and the three font sources (paths or bytes). */
export function renderPdf(spec: DocumentSpec, PDFDocument: any, f: { R: any; B: any; I: any }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4', margin: 56, bufferPages: true, font: f.R,
        info: { Title: spec.title, Creator: 'BiForge', Producer: 'BiForge' },
      });
      const chunks: any[] = [];
      doc.on('data', (c: any) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.registerFont('R', f.R); doc.registerFont('B', f.B); doc.registerFont('I', f.I);
      const left = () => doc.page.margins.left;
      const contentWidth = () => doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const bottom = () => doc.page.height - doc.page.margins.bottom;
      const ensure = (h: number) => { if (doc.y + h > bottom()) doc.addPage(); };

      doc.font('B').fontSize(20).fillColor('#10263d').text(spec.title, left(), doc.y, { width: contentWidth() });
      doc.moveDown(0.4);
      doc.moveTo(left(), doc.y).lineTo(left() + contentWidth(), doc.y).lineWidth(0.8).strokeColor('#c5d2e0').stroke();
      doc.moveDown(0.8);

      for (const b of spec.blocks) {
        if (b.type === 'heading') {
          ensure(70);
          doc.moveDown(0.5);
          doc.font('B').fontSize(14).fillColor('#1f3a5f').text(b.text, left(), doc.y, { width: contentWidth() });
          doc.moveDown(0.3);
        } else if (b.type === 'paragraph') {
          doc.font('R').fontSize(11).fillColor('#1b2733').text(b.text, left(), doc.y, { width: contentWidth(), lineGap: 3 });
          doc.moveDown(0.6);
        } else if (b.type === 'bullets' || b.type === 'numbered') {
          doc.font('R').fontSize(11).fillColor('#1b2733');
          doc.list(b.items, left(), doc.y, {
            width: contentWidth(), lineGap: 2, bulletRadius: 2, textIndent: 18, bulletIndent: 4,
            listType: b.type === 'numbered' ? 'numbered' : 'bullet',
          });
          doc.x = left();
          doc.moveDown(0.6);
        } else if (b.type === 'table') {
          const pad = 5;
          const widths = columnShares(b.headers, b.rows, contentWidth());
          const rowHeight = (cells: string[], font: 'R' | 'B') => {
            doc.font(font).fontSize(10);
            return Math.max(...cells.map((t, i) => doc.heightOfString(t || ' ', { width: widths[i] - 2 * pad }))) + 2 * pad;
          };
          const drawRow = (cells: string[], header: boolean) => {
            const font = header ? 'B' : 'R';
            const h = rowHeight(cells, font);
            if (doc.y + h > bottom()) { doc.addPage(); if (!header) drawRow(b.headers, true); }
            const y = doc.y;
            let x = left();
            cells.forEach((t, i) => {
              doc.rect(x, y, widths[i], h).fillAndStroke(header ? '#e8eef4' : '#ffffff', '#b0b8c4');
              doc.fillColor('#1b2733').font(font).fontSize(10).text(t, x + pad, y + pad, { width: widths[i] - 2 * pad });
              x += widths[i];
            });
            doc.x = left();
            doc.y = y + h;
          };
          drawRow(b.headers, true);
          for (const r of b.rows) drawRow(r, false);
          doc.moveDown(0.8);
        }
      }

      // Page numbers. The bottom margin is zeroed while writing so the footer never triggers a new page.
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const m = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        doc.font('R').fontSize(9).fillColor('#7f93aa')
          .text(String(i - range.start + 1), 0, doc.page.height - 36, { width: doc.page.width, align: 'center', lineBreak: false });
        doc.page.margins.bottom = m;
      }
      doc.end();
    } catch (e) { reject(e); }
  });
}
