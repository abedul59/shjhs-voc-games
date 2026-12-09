import { AlignmentType, BorderStyle, Document, Packer, Paragraph, Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType } from 'docx';
import { holidayAnswerGroups } from './holiday-homework.js';

const labels = ['A', 'B', 'C', 'D'];
const pageWidth = 11906;
const pageHeight = 16838;
const contentWidth = 10600;
const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
const run = (text, bold = false, size = 21) => new TextRun({ text: String(text ?? ''), bold, size, font: 'Times New Roman' });
const line = (children, after = 0, alignment = AlignmentType.LEFT) => new Paragraph({
  children: Array.isArray(children) ? children : [run(children)], alignment,
  spacing: { before: 0, after, line: 245 }
});
const title = metadata => `${metadata.schoolName} ${metadata.schoolYear}學年度 ${metadata.grade}年級英語${metadata.season}作業`;
const titleSize = metadata => Math.max(20, Math.min(29, Math.floor(900 / [...title(metadata)].length)));

const optionsTable = (options, columns) => new Table({
  width: { size: contentWidth, type: WidthType.DXA }, layout: TableLayoutType.FIXED,
  columnWidths: Array(columns).fill(Math.floor(contentWidth / columns)), borders: noBorders,
  rows: Array.from({ length: 4 / columns }, (_, rowIndex) => new TableRow({
    children: options.slice(rowIndex * columns, (rowIndex + 1) * columns).map((option, index) => new TableCell({
      width: { size: Math.floor(contentWidth / columns), type: WidthType.DXA }, borders: noBorders,
      margins: { top: 0, bottom: 0, left: 280, right: 40 },
      children: [line([run(`(${labels[rowIndex * columns + index]}) ${option}`, false, columns === 4 ? 18 : 20)])]
    }))
  }))
});

const answerTable = (items, groupSize, twoPages) => {
  const groups = holidayAnswerGroups(items, groupSize);
  const columns = twoPages ? 3 : 4;
  const width = Math.floor(contentWidth / columns);
  return new Table({
    width: { size: contentWidth, type: WidthType.DXA }, layout: TableLayoutType.FIXED,
    columnWidths: Array(columns).fill(width), borders: noBorders,
    rows: Array.from({ length: Math.ceil(groups.length / columns) }, (_, rowIndex) => new TableRow({
      children: Array.from({ length: columns }, (_, columnIndex) => new TableCell({
        width: { size: width, type: WidthType.DXA }, borders: noBorders,
        margins: { top: 30, bottom: 110, left: 100, right: 60 },
        children: groups[rowIndex * columns + columnIndex]?.map(item => line([
          run(`${item.number}.　`, true, 20), run(item.type === 'writing' ? item.answer : labels[item.answerIndex], false, 20)
        ])) || [line('')]
      }))
    }))
  });
};

const pageChildren = (data, items, pageIndex) => {
  const children = [];
  if (pageIndex === 0) {
    children.push(line([run(`${title(data.metadata)}${data.mode === 'answer' && data.answerStyle === 'key' ? '－答案表' : ''}`, true, titleSize(data.metadata))], 80, AlignmentType.CENTER));
    if (!(data.mode === 'answer' && data.answerStyle === 'key')) {
      children.push(line('班級：________　姓名：________________　座號：______', 40));
      if (data.metadata.subtitle) children.push(line(data.metadata.subtitle, 100, AlignmentType.CENTER));
    }
  }
  if (data.mode === 'answer' && data.answerStyle === 'key') {
    children.push(answerTable(items, data.answerGroupSize, data.pages.length === 2));
  } else {
    for (const item of items) {
      if (item.sectionLabel) children.push(line([run(item.sectionLabel, true, 22)], 55));
      if (item.type === 'writing') {
        children.push(line([run(`${item.number}.　`, true), run(item.prompt), run(`　${data.mode === 'answer' ? item.answer : '____________________________'}`)], 65));
      } else {
        children.push(line([run(`（${data.mode === 'answer' ? labels[item.answerIndex] : '　'}） ${item.number}.　`, true), run(item.prompt)], 20));
        children.push(optionsTable(item.options, data.choiceColumns?.[item.type] === 4 ? 4 : 2));
        children.push(line('', 45));
      }
    }
  }
  return children;
};

export function buildHolidayWordDocument(data) {
  return new Document({ sections: data.pages.map((items, pageIndex) => ({
    properties: { page: { size: { width: pageWidth, height: pageHeight }, margin: { top: 540, right: 650, bottom: 540, left: 650 } } },
    children: pageChildren(data, items, pageIndex)
  })) });
}

export async function downloadHolidayWord(data) {
  const blob = await Packer.toBlob(buildHolidayWordDocument(data));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${String(data.fileName || '英語寒暑假作業').replace(/[\\/:*?"<>|]/g, '_')}_${data.mode === 'question' ? '題目卷' : '答案卷'}.docx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
