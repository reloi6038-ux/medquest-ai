'use strict';

const certificateService = require('../services/certificateService');

async function listMine(req, res, next) {
  try {
    const certs = await certificateService.listForUser(req.userId);
    res.json({
      success: true,
      data: {
        certificates: certs.map((c) => ({
          certificateId: c.certificateId,
          examinationTitle: c.examinationTitle,
          departmentName: c.departmentName,
          specialtyName: c.specialtyName,
          score: c.score,
          grade: c.grade,
          issuedAt: c.issuedAt,
          status: c.status,
        })),
      },
    });
  } catch (err) { next(err); }
}

async function getOwned(req, res, next) {
  try {
    const isAdmin = req.user && req.user.role === 'admin';
    const cert = await certificateService.getOwned({
      certificateId: req.params.certificateId,
      userId: req.userId,
      isAdmin,
    });
    res.json({ success: true, data: { certificate: cert } });
  } catch (err) { next(err); }
}

async function downloadPdf(req, res, next) {
  try {
    const isAdmin = req.user && req.user.role === 'admin';
    const cert = await certificateService.getOwned({
      certificateId: req.params.certificateId,
      userId: req.userId,
      isAdmin,
    });
    const buffer = await certificateService.generatePdf(cert);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="' + cert.certificateId + '.pdf"');
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  } catch (err) { next(err); }
}

async function verifyPublic(req, res, next) {
  try {
    const result = await certificateService.verifyPublic(req.params.certificateId);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

async function getQrPng(req, res, next) {
  try {
    const Certificate = require('../models/Certificate');
    const qrService = require('../services/qrService');
    const cert = await Certificate.findOne({ certificateId: req.params.certificateId }).lean();
    if (!cert) {
      return res.status(404).json({
        success: false,
        error: { code: 'CERTIFICATE_NOT_FOUND', message: 'Certificate not found' },
      });
    }
    const url = cert.verificationUrl || qrService.buildVerificationUrl(cert.certificateId);
    const buffer = await qrService.generateQrBuffer(url);
    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'public, max-age=86400, immutable');
    res.send(buffer);
  } catch (err) { next(err); }
}

async function revoke(req, res, next) {
  try {
    const cert = await certificateService.revoke({
      certificateId: req.params.certificateId,
      reason: req.body.reason || '',
      adminId: req.userId,
    });
    res.json({
      success: true,
      data: {
        certificateId: cert.certificateId,
        status: cert.status,
        revokedAt: cert.revokedAt,
        revokedReason: cert.revokedReason,
      },
    });
  } catch (err) { next(err); }
}

module.exports = { listMine, getOwned, downloadPdf, verifyPublic, getQrPng, revoke };