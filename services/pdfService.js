'use strict';

/**
 * services/pdfService.js
 * ---------------------------------------------------------------------------
 * Generates a professional certificate PDF using pdfkit (pure JS).
 *
 * Design:
 *   - A4 landscape (842 x 595 pt)
 *   - Navy border, teal accent line, mint background block
 *   - Platform name, certificate title, holder name (large), exam details
 *   - Score + grade badge
 *   - QR code bottom-right (verification URL)
 *   - Certificate ID + issue date bottom-left
 *   - Signatory line centered
 *   - Mandatory disclaimer in small print at the bottom
 *
 * Returns a Buffer — caller decides whether to stream it or persist it.
 * ---------------------------------------------------------------------------
 */

const PDFDocument = require('pdfkit');
const appConfig = require('../config/app');
const qrService = require('./qrService');

const COLORS = {
  navy: '#102A43',
  teal: '#0D9488',
  mint: '#DDF7F0',
  slate: '#334155',
  white: '#FFFFFF',
  light: '#F4F8FB',
  gold: '#C9A227',
};

/**
 * @param {object} cert  A Certificate document (or plain object with same fields)
 * @returns {Promise<Buffer>}
 */
async function generateCertificatePdf(cert) {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    info: {
      Title: `Certificate ${cert.certificateId}`,
      Author: 'MedQuest AI',
      Subject: 'Certificate of Achievement — Medical Knowledge Assessment',
      Keywords: 'medical education, quiz, certificate',
    },
  });

  const buffers = [];
  doc.on('data', (chunk) => buffers.push(chunk));

  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);
  });

  // --- Page geometry -------------------------------------------------------
  const W = doc.page.width;   // 842
  const H = doc.page.height;  // 595

  // Background
  doc.rect(0, 0, W, H).fill(COLORS.light);

  // Navy border
  doc.rect(20, 20, W - 40, H - 40).lineWidth(6).stroke(COLORS.navy);

  // Mint accent block (top)
  doc.rect(20, 20, W - 40, 70).fill(COLORS.navy);

  // Platform name
  doc.fillColor(COLORS.white).font('Helvetica-Bold').fontSize(22)
    .text('MedQuest AI', 40, 42, { width: W - 80, align: 'left' });

  doc.fillColor(COLORS.mint).font('Helvetica').fontSize(11)
    .text('Medical & Surgical Knowledge Challenge', 40, 70, { width: W - 80, align: 'left' });

  // Certificate title
  doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(14)
    .text('CERTIFICATE OF ACHIEVEMENT', 0, 120, { width: W, align: 'center' });

  doc.fillColor(COLORS.teal).font('Helvetica').fontSize(11)
    .text('Medical Knowledge Assessment', 0, 142, { width: W, align: 'center' });

  // "Presented to"
  doc.fillColor(COLORS.slate).font('Helvetica').fontSize(12)
    .text('This certificate is presented to', 0, 185, { width: W, align: 'center' });

  // Holder name (large)
  doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(34)
    .text(cert.holderName, 60, 210, { width: W - 120, align: 'center' });

  // Teal underline under the name
  const nameWidth = Math.min(W - 120, 420);
  doc.moveTo((W - nameWidth) / 2, 258).lineTo((W + nameWidth) / 2, 258)
    .lineWidth(1.5).stroke(COLORS.teal);

  // Exam details
  doc.fillColor(COLORS.slate).font('Helvetica').fontSize(12)
    .text('for successfully completing the assessment', 0, 275, { width: W, align: 'center' });

  doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(15)
    .text(cert.examinationTitle, 60, 300, { width: W - 120, align: 'center' });

  const deptLine = [cert.departmentName, cert.specialtyName].filter(Boolean).join(' — ');
  if (deptLine) {
    doc.fillColor(COLORS.slate).font('Helvetica-Oblique').fontSize(11)
      .text(deptLine, 60, 325, { width: W - 120, align: 'center' });
  }

  // Score + grade badges (center row)
  drawBadge(doc, {
    label: 'SCORE',
    value: `${Number(cert.score).toFixed(1)}%`,
    x: W / 2 - 150, y: 365, w: 140, h: 60,
    color: COLORS.teal,
  });
  drawBadge(doc, {
    label: 'GRADE',
    value: String(cert.grade).toUpperCase(),
    x: W / 2 + 10, y: 365, w: 140, h: 60,
    color: COLORS.navy,
  });

  // Left column: cert id + issue date
  doc.fillColor(COLORS.slate).font('Helvetica').fontSize(9)
    .text('Certificate ID', 50, H - 130, { width: 200 });
  doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(11)
    .text(cert.certificateId, 50, H - 116, { width: 260 });

  const issued = new Date(cert.issuedAt).toISOString().slice(0, 10);
  doc.fillColor(COLORS.slate).font('Helvetica').fontSize(9)
    .text('Issue Date', 50, H - 96, { width: 200 });
  doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(11)
    .text(issued, 50, H - 82, { width: 200 });

  // Center: signature block — name ABOVE the line, role BELOW
  // Name: Kelvin Ikpeni (stored on cert, defaults to Kelvin Ikpeni)
  doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(13)
    .text(cert.signatory || 'Kelvin Ikpeni', W / 2 - 150, H - 112, { width: 300, align: 'center' });

  // Signature line
  doc.moveTo(W / 2 - 100, H - 92).lineTo(W / 2 + 100, H - 92)
    .lineWidth(1).stroke(COLORS.slate);

  // Role label under the line
  doc.fillColor(COLORS.slate).font('Helvetica').fontSize(9)
    .text('Authorized Signatory', W / 2 - 100, H - 84, { width: 200, align: 'center' });

  // Right: QR code
  try {
    const verifyUrl = cert.verificationUrl || qrService.buildVerificationUrl(cert.certificateId);
    const qrBuffer = await qrService.generateQrBuffer(verifyUrl);
    const qrSize = 90;
    const qrX = W - 50 - qrSize;
    const qrY = H - 50 - qrSize - 18;
    doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });
    doc.fillColor(COLORS.slate).font('Helvetica').fontSize(8)
      .text('Scan to verify', qrX, qrY + qrSize + 4, { width: qrSize, align: 'center' });
  } catch (err) {
    // If QR fails, do not break the PDF — log and continue.
    console.error('[pdfService] QR generation failed:', err.message);
  }

  // Mandatory disclaimer (small print, bottom center)
  doc.fillColor(COLORS.slate).font('Helvetica-Oblique').fontSize(7)
    .text(
      'This certificate recognizes successful completion of an educational knowledge assessment. '
      + 'It is not an accredited medical qualification, professional licence, specialist certification, '
      + 'or authorization to practise medicine.',
      60, H - 45, { width: W - 120, align: 'center' }
    );

  doc.end();
  return done;
}

/**
 * Draw a score/grade badge rectangle with a label and value.
 */
function drawBadge(doc, { label, value, x, y, w, h, color }) {
  doc.roundedRect(x, y, w, h, 8).fillAndStroke(COLORS.white, color);
  doc.fillColor(COLORS.slate).font('Helvetica').fontSize(9)
    .text(label, x, y + 10, { width: w, align: 'center' });
  doc.fillColor(color).font('Helvetica-Bold').fontSize(20)
    .text(value, x, y + 24, { width: w, align: 'center' });
}

module.exports = { generateCertificatePdf };