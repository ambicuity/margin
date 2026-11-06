// Test helper: a real .docx (heading, emphasis, list, table, image), built with
// the same `docx` library Margin uses for Word export.
import { Document, HeadingLevel, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from 'docx';

export const PNG_1PX = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

export async function sampleDocx(title = 'Quarterly report'): Promise<ArrayBuffer> {
  const cell = (text: string) => new TableCell({ children: [new Paragraph(text)] });
  const doc = new Document({
    sections: [{
      children: [
        new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }),
        new Paragraph({ children: [new TextRun('This is '), new TextRun({ text: 'important', bold: true }), new TextRun(' and '), new TextRun({ text: 'subtle', italics: true }), new TextRun('.')] }),
        new Paragraph({ text: 'Details', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({ text: 'First point', bullet: { level: 0 } }),
        new Paragraph({ text: 'Second point', bullet: { level: 0 } }),
        new Table({ rows: [new TableRow({ children: [cell('Name'), cell('Words')] }), new TableRow({ children: [cell('Alice'), cell('2,183')] })] }),
        new Paragraph({ children: [new ImageRun({ type: 'png', data: PNG_1PX, transformation: { width: 10, height: 10 } })] }),
      ],
    }],
  });
  const buf = await Packer.toBuffer(doc);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}
