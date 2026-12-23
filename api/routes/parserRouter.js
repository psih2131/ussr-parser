import express from 'express';
import ParserController from '../controllers/ParserController.js';
import adminAuthMiddleware from '../middleware/adminAuthMiddleware.js';

const router = express.Router();
const parserController = new ParserController();

router.use(adminAuthMiddleware);

// рабочие специальности
router.get('/rab-spec', parserController.getRabSpecAll.bind(parserController));
router.get('/rab-spec/export', parserController.getRabSpecExport.bind(parserController));
router.delete('/rab-spec', parserController.deleteRabSpecAll.bind(parserController));
router.get('/rab-spec/:id', parserController.getRabSpecById.bind(parserController));

// профпереподготовка
router.get('/prof-pere', parserController.getProfPereAll.bind(parserController));
router.get('/prof-pere/export', parserController.getProfPereExport.bind(parserController));
router.delete('/prof-pere', parserController.deleteProfPereAll.bind(parserController));
router.get('/prof-pere/:id', parserController.getProfPereById.bind(parserController));

// повышение квалификации
router.get('/pov-kval', parserController.getPovKvalAll.bind(parserController));
router.get('/pov-kval/export', parserController.getPovKvalExport.bind(parserController));
router.delete('/pov-kval', parserController.deletePovKvalAll.bind(parserController));
router.get('/pov-kval/:id', parserController.getPovKvalById.bind(parserController));

// аттестация
router.get('/attestaciya', parserController.getAttestaciyaAll.bind(parserController));
router.get('/attestaciya/export', parserController.getAttestaciyaExport.bind(parserController));
router.delete('/attestaciya', parserController.deleteAttestaciyaAll.bind(parserController));
router.get('/attestaciya/:id', parserController.getAttestaciyaById.bind(parserController));

// запуск / статус по имени парсера (например rab-spec, prof-pere, pov-kval, attestaciya)
router.post('/start/:name', parserController.start.bind(parserController));
router.post('/start-missing/:name', parserController.startMissing.bind(parserController));
router.post('/start-one/:name', parserController.startOne.bind(parserController));
router.get('/status', parserController.getStatus.bind(parserController));

export default router;
