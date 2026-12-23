import express from 'express';
import AiController from '../controllers/AiController.js';
import adminAuthMiddleware from '../middleware/adminAuthMiddleware.js';

const router = express.Router();
const aiController = new AiController();

router.use(adminAuthMiddleware);

router.post('/rab-spec/enrich', aiController.enrichRabSpec.bind(aiController));
router.post('/rab-spec/enrich-all', aiController.enrichRabSpecAll.bind(aiController));
router.post('/rab-spec/enrich-missing', aiController.enrichRabSpecMissing.bind(aiController));
router.post('/rab-spec/enrich-all/:count', aiController.enrichRabSpecCount.bind(aiController));
router.get('/rab-spec/status', aiController.getEnrichStatus.bind(aiController));

router.post('/prof-pere/enrich', aiController.enrichProfPere.bind(aiController));
router.post('/prof-pere/enrich-all', aiController.enrichProfPereAll.bind(aiController));
router.post('/prof-pere/enrich-missing', aiController.enrichProfPereMissing.bind(aiController));
router.post('/prof-pere/enrich-all/:count', aiController.enrichProfPereCount.bind(aiController));
router.get('/prof-pere/status', aiController.getEnrichStatus.bind(aiController));

router.post('/pov-kval/enrich', aiController.enrichPovKval.bind(aiController));
router.post('/pov-kval/enrich-all', aiController.enrichPovKvalAll.bind(aiController));
router.post('/pov-kval/enrich-missing', aiController.enrichPovKvalMissing.bind(aiController));
router.post('/pov-kval/enrich-all/:count', aiController.enrichPovKvalCount.bind(aiController));
router.get('/pov-kval/status', aiController.getEnrichStatus.bind(aiController));

router.post('/attestaciya/enrich', aiController.enrichAttestaciya.bind(aiController));
router.post('/attestaciya/enrich-all', aiController.enrichAttestaciyaAll.bind(aiController));
router.post('/attestaciya/enrich-missing', aiController.enrichAttestaciyaMissing.bind(aiController));
router.post('/attestaciya/enrich-all/:count', aiController.enrichAttestaciyaCount.bind(aiController));
router.get('/attestaciya/status', aiController.getEnrichStatus.bind(aiController));

export default router;
