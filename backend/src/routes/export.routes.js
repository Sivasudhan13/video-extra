const express = require('express');
const exportController = require('../controllers/export.controller');
const { protect } = require('../middleware/auth.middleware');
const validateRequest = require('../middleware/validate.middleware');
const { exportCreateValidator } = require('../validators/processing.validator');

const router = express.Router();

router.use(protect);

router.get('/capabilities', exportController.getExportCapabilities);
router.post('/create', exportCreateValidator, validateRequest, exportController.createExport);
router.delete('/files', exportController.deleteOutputFiles);
router.get('/:id/status', exportController.getExportStatus);
router.get('/:id/download', exportController.downloadExportOrFile);

module.exports = router;
