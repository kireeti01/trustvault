import { Router } from 'express';
import { getDocumentAuditController } from '../controllers/adminController.js';
import {
  deleteDocumentController,
  downloadDocumentController,
  getDocumentMetadataController,
  listMyAuditLogsController,
  listOwnedDocumentsController,
  listSharedDocumentsController,
  uploadDocumentController,
  viewDocumentController,
} from '../controllers/documentController.js';
import {
  listPermissionsController,
  revokePermissionController,
  shareDocumentController,
} from '../controllers/permissionController.js';
import { authenticate, verifyCsrf } from '../middleware/auth.js';
import { createUploadMiddleware } from '../middleware/upload.js';

export function createDocumentRouter(): Router {
  const router = Router();
  const upload = createUploadMiddleware();

  router.use(authenticate);

  router.post('/upload', verifyCsrf, upload.single('file'), uploadDocumentController);
  router.get('/owned', listOwnedDocumentsController);
  router.get('/shared', listSharedDocumentsController);
  router.get('/audit/mine', listMyAuditLogsController);

  router.get('/:id', getDocumentMetadataController);
  router.get('/:id/view', viewDocumentController);
  router.get('/:id/download', downloadDocumentController);
  router.delete('/:id', verifyCsrf, deleteDocumentController);

  router.post('/:id/share', verifyCsrf, shareDocumentController);
  router.get('/:id/permissions', listPermissionsController);
  router.delete('/:id/share/:userId', verifyCsrf, revokePermissionController);
  router.get('/:id/audit', getDocumentAuditController);

  return router;
}
