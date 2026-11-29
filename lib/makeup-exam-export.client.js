import { AlignmentType, BorderStyle, Document, Packer, Paragraph, Table, TableCell, TableLayoutType, TableRow, TabStopType, TextRun, WidthType } from 'docx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

const labels = ['A', 'B', 'C', 'D'];
const modeName = { question: '題目卷', answer: '正確答案卷', bank: '題庫卷' };
const safeName = value => String(value || '英語補考').replace(/[\\/:*?"<>|]/g, '_');
const fileName = (metadata, mode, extension) => `${safeName(metadata.fileName || metadata.examTitle)}_${modeName[mode]}.${extension}`;
const run = (text, bold = false, size = 23) => new TextRun({ text: String(text), bold, font: 'Times New Roman', size });
const line = (children, after = 0, alignment = AlignmentType.LEFT, before = 0) => new Paragraph({
  children: Array.isArray(children) ? children : [run(children)],
  alignment, spacing: { before, after, line: 270 }
});
const contentWidth = 10546;
const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
const titleText = metadata => `${metadata.schoolName}${metadata.schoolYear}學年度第${metadata.semester}學期 ${metadata.grade}年級 ${metadata.examTitle}`;
const titleSize = metadata => {
  const units = [...titleText(metadata)].reduce((total, character) => total + (/\p{Script=Han}/u.test(character) ? 1 : 0.55), 0);
  return Math.round(Math.max(8, Math.min(14, 14 * 39 / Math.max(39, units))) * 2);
};
const optionsTable = (options, columns) => new Table({
  width: { size: contentWidth, type: WidthType.DXA },
  columnWidths: Array(columns).fill(Math.floor(contentWidth / columns)),
  layout: TableLayoutType.FIXED,
  borders: noBorders,
  rows: Array.from({ length: 4 / columns }, (_, rowIndex) => new TableRow({
    children: options.slice(rowIndex * columns, (rowIndex + 1) * columns).map((option, index) => new TableCell({
      width: { size: Math.floor(contentWidth / columns), type: WidthType.DXA },
      borders: noBorders,
      margins: { top: 0, bottom: 0, left: 260, right: 60 },
      children: [line([run(`(${labels[rowIndex * columns + index]}) ${option}`, false, columns === 4 ? 20 : 22)])]
    }))
  }))
});

function pageChildren(metadata, questions, mode, pageIndex, choiceColumns) {
  const children = [
    line([run(titleText(metadata), false, titleSize(metadata))], 110, AlignmentType.CENTER),
    new Paragraph({ children: [run('班級：________　姓名：________________　座號：______'), run('\t得分：________／100')],
      tabStops: [{ type: TabStopType.RIGHT, position: contentWidth }], spacing: { after: 80, line: 270 } }),
    line('選擇題共 20 題，每題 5 分。請將正確選項填入題目前的（　）。', 180)
  ];
  questions.forEach((question, index) => {
    const answer = mode === 'question' ? '（　）' : `（${labels[question.answerIndex] || '？'}）`;
    children.push(line([run(`${answer}  ${pageIndex * 10 + index + 1}.  `, true), run(question.prompt)], 35, AlignmentType.LEFT, index ? 80 : 0));
    children.push(optionsTable(question.options, choiceColumns));
  });
  return children;
}

export function buildMakeupWordDocument(metadata, questions, mode, choiceColumns = 2) {
  return new Document({ sections: [0, 1].map(pageIndex => ({
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 680, right: 680, bottom: 680, left: 680 } } },
    children: pageChildren(metadata, questions.slice(pageIndex * 10, pageIndex * 10 + 10), mode, pageIndex, choiceColumns)
  })) });
}

export async function downloadMakeupWord(metadata, questions, mode, choiceColumns = 2) {
  const blob = await Packer.toBlob(buildMakeupWordDocument(metadata, questions, mode, choiceColumns));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName(metadata, mode, 'docx');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadMakeupPdf(elements, metadata, mode) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  for (const [index, element] of elements.entries()) {
    if (index) pdf.addPage();
    const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#fff', useCORS: true, logging: false });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  }
  pdf.save(fileName(metadata, mode, 'pdf'));
}
