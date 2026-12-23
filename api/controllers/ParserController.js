import RabSpecService from '../services/RabSpecService.js';
import ProfPereService from '../services/ProfPereService.js';
import PovKvalService from '../services/PovKvalService.js';
import AttestaciyaService from '../services/AttestaciyaService.js';
import ApiErrors from '../exeptions/apiErrors.js';

class ParserController {
  constructor() {
    this.rabSpecService = new RabSpecService();
    this.profPereService = new ProfPereService();
    this.povKvalService = new PovKvalService();
    this.attestaciyaService = new AttestaciyaService();
  }

  #serviceByName(name) {
    if (name === 'rab-spec') return this.rabSpecService;
    if (name === 'prof-pere') return this.profPereService;
    if (name === 'pov-kval') return this.povKvalService;
    if (name === 'attestaciya') return this.attestaciyaService;
    throw ApiErrors.BadRequest(`Неизвестный парсер: ${name}`);
  }

  async getRabSpecAll(req, res, next) {
    try {
      const posts = await this.rabSpecService.getAll();

      return res.status(200).json({
        success: true,
        data: { posts },
      });
    } catch (error) {
      next(error);
    }
  }

  async getRabSpecExport(req, res, next) {
    try {
      const posts = await this.rabSpecService.getAllFull();

      return res.status(200).json({
        success: true,
        data: { posts },
      });
    } catch (error) {
      next(error);
    }
  }

  async getRabSpecById(req, res, next) {
    try {
      const post = await this.rabSpecService.getById(req.params.id);

      return res.status(200).json({
        success: true,
        data: { post },
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteRabSpecAll(req, res, next) {
    try {
      const result = await this.rabSpecService.deleteAll();

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getProfPereAll(req, res, next) {
    try {
      const posts = await this.profPereService.getAll();

      return res.status(200).json({
        success: true,
        data: { posts },
      });
    } catch (error) {
      next(error);
    }
  }

  async getProfPereExport(req, res, next) {
    try {
      const posts = await this.profPereService.getAllFull();

      return res.status(200).json({
        success: true,
        data: { posts },
      });
    } catch (error) {
      next(error);
    }
  }

  async getProfPereById(req, res, next) {
    try {
      const post = await this.profPereService.getById(req.params.id);

      return res.status(200).json({
        success: true,
        data: { post },
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteProfPereAll(req, res, next) {
    try {
      const result = await this.profPereService.deleteAll();

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getPovKvalAll(req, res, next) {
    try {
      const posts = await this.povKvalService.getAll();

      return res.status(200).json({
        success: true,
        data: { posts },
      });
    } catch (error) {
      next(error);
    }
  }

  async getPovKvalExport(req, res, next) {
    try {
      const posts = await this.povKvalService.getAllFull();

      return res.status(200).json({
        success: true,
        data: { posts },
      });
    } catch (error) {
      next(error);
    }
  }

  async getPovKvalById(req, res, next) {
    try {
      const post = await this.povKvalService.getById(req.params.id);

      return res.status(200).json({
        success: true,
        data: { post },
      });
    } catch (error) {
      next(error);
    }
  }

  async deletePovKvalAll(req, res, next) {
    try {
      const result = await this.povKvalService.deleteAll();

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAttestaciyaAll(req, res, next) {
    try {
      const posts = await this.attestaciyaService.getAll();

      return res.status(200).json({
        success: true,
        data: { posts },
      });
    } catch (error) {
      next(error);
    }
  }

  async getAttestaciyaExport(req, res, next) {
    try {
      const posts = await this.attestaciyaService.getAllFull();

      return res.status(200).json({
        success: true,
        data: { posts },
      });
    } catch (error) {
      next(error);
    }
  }

  async getAttestaciyaById(req, res, next) {
    try {
      const post = await this.attestaciyaService.getById(req.params.id);

      return res.status(200).json({
        success: true,
        data: { post },
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteAttestaciyaAll(req, res, next) {
    try {
      const result = await this.attestaciyaService.deleteAll();

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async start(req, res, next) {
    try {
      const { name } = req.params;
      const status = await this.#serviceByName(name).start(name);

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async startMissing(req, res, next) {
    try {
      const { name } = req.params;
      const status = await this.#serviceByName(name).startMissing(name);

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async startOne(req, res, next) {
    try {
      const { name } = req.params;
      const { url } = req.body;
      const status = await this.#serviceByName(name).startOne(name, url);

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async getStatus(req, res, next) {
    try {
      return res.status(200).json({
        success: true,
        data: {
          'rab-spec': this.rabSpecService.getStatus(),
          'prof-pere': this.profPereService.getStatus(),
          'pov-kval': this.povKvalService.getStatus(),
          attestaciya: this.attestaciyaService.getStatus(),
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export default ParserController;
