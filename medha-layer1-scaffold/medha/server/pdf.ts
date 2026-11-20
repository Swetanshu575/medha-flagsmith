import PDFDocument from 'pdfkit';
import type { ConsultationReport, TrackPlan } from '../shared/types';

// NOTE: pdfkit's built-in fonts cover Latin text only. For Devanagari output, embed a Noto Sans Devanagari font.
export function buildPdf(report: ConsultationReport): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 54, info: { Title: 'Medha health report' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const h = (t: string) => doc.moveDown(0.8).font('Helvetica-Bold').fontSize(14).fillColor('#1F6F5C').text(t).moveDown(0.2);
    const p = (t: string) => doc.font('Helvetica').fontSize(11).fillColor('#12302B').text(t, { lineGap: 2 });
    const list = (items: string[]) => items.forEach((i) => doc.font('Helvetica').fontSize(11).fillColor('#12302B').text(`\u2022 ${i}`, { indent: 10, lineGap: 2 }));

    doc.font('Helvetica-Bold').fontSize(22).fillColor('#12302B').text('Medha health report');
    doc.font('Helvetica').fontSize(10).fillColor('#5B6F69')
      .text(`${report.profile.name}, age ${report.profile.age}  |  Topic: ${report.condition}  |  ${new Date(report.startedAt).toLocaleDateString()}`);

    if (report.escalation.level === 'urgent') {
      h('Please see a doctor urgently');
      p('During your consultation you mentioned: ' + report.escalation.reasons.join('; ') + '. Please see a doctor or go to emergency care today.');
    }

    const plan = report.plan;
    if (!plan) {
      h('Summary');
      p(report.summary);
    } else {
      h('Summary'); p(plan.summary);
      h('How this works in your body'); p(plan.mechanism);
      h('A word of reassurance'); p(plan.reassurance);
      const track = (title: string, t: TrackPlan) => {
        doc.addPage();
        doc.font('Helvetica-Bold').fontSize(18).fillColor('#12302B').text(title);
        p(t.overview);
        h('Diet chart'); list(t.diet);
        h('Daily routine'); list(t.routine);
        h('Exercise plan'); list(t.exercise);
        h('Be careful about'); list(t.cautions);
      };
      track('Ayurveda and yoga track', plan.ayurveda);
      track('Allopathy track', plan.allopathy);
    }

    doc.moveDown(1.5).font('Helvetica-Oblique').fontSize(9).fillColor('#5B6F69')
      .text('Medha is an AI companion and gives general guidance, not a medical diagnosis. Please consult a qualified doctor before changing any treatment.');
    doc.end();
  });
}
