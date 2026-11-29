import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

const labels = ['A', 'B', 'C', 'D'];
const modeName = { question: '題目卷', answer: '正確答案卷', bank: '題庫卷' };
const safeName = value => String(value || '英語補考').replace(/[\\/:*?"<>|]/g, '_');
const fileName = (metadata, mode, extension) => `${safeName(metadata.fileName || metadata.examTitle)}_${modeName[mode]}.${extension}`;
const run = (text, bold = false) => new TextRun({ text: String(text), bold, font: 'Times New Roman', size: 23 });
const line = (children, after = 0, alignment = AlignmentType.LEFT) => new Paragraph({
  children: Array.isArray(children) ? children : [run(children)],
  alignment, spacing: { after, line: 270 }
});

function pageChildren(metadata, questions, mode, pageIndex) {
  const children = [
    line(`${metadata.schoolName}${metadata.schoolYear}學年度第${metadata.semester}學期 ${metadata.grade}年級 ${metadata.examTitle}`, 70, AlignmentType.CENTER),
    line(modeName[mode], 120, AlignmentType.CENTER),
    line(`${metadata.grade}年　　班　座號　　　姓名　　　　　　　　　`, 100, AlignmentType.RIGHT),
    line('選擇題共 20 題，每題 5 分。請將正確選項填入題目前的 {　}。', 280)
  ];
  questions.forEach((question, index) => {
    const answer = mode === 'question' ? '{　}' : `{${labels[question.answerIndex] || '？'}}`;
    children.push(line([run(`${answer}  ${pageIndex * 10 + index + 1}.  `, true), run(question.prompt)], 65));
    children.push(line([run(`       (A) ${question.options[0]}     (B) ${question.options[1]}`)], 0));
    children.push(line([run(`       (C) ${question.options[2]}     (D) ${question.options[3]}`)], 160));
  });
  children.push(line(`第 ${pageIndex + 1} 頁／共 2 頁`, 0, AlignmentType.CENTER));
  return children;
}

export async function downloadMakeupWord(metadata, questions, mode) {
  const wordDocument = new Document({ sections: [0, 1].map(pageIndex => ({
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 680, right: 680, bottom: 680, left: 680 } } },
    children: pageChildren(metadata, questions.slice(pageIndex * 10, pageIndex * 10 + 10), mode, pageIndex)
  })) });
  const blob = await Packer.toBlob(wordDocument);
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
