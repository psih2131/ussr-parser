import AiService from '../services/AiService.js';
import ApiErrors from '../exeptions/apiErrors.js';

class AiController {
  constructor() {
    this.aiService = new AiService();
  }

  async enrichRabSpec(req, res, next) {
    try {
      const { data, id } = req.body;

      if (data == null || data === '') {
        throw ApiErrors.BadRequest('Нет данных для запроса');
      }

      if (id == null || id === '') {
        throw ApiErrors.BadRequest('Нет id поста');
      }

      const result = await this.aiService.deepseekRequest(id, data);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichRabSpecAll(req, res, next) {
    try {
      const status = await this.aiService.enrichAllRabSpec();

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichRabSpecMissing(req, res, next) {
    try {
      const status = await this.aiService.enrichMissingRabSpec();

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichRabSpecCount(req, res, next) {
    try {
      const status = await this.aiService.enrichAllRabSpec(this.parseEnrichCount(req.params.count));

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichProfPere(req, res, next) {
    try {
      const { data, id } = req.body;

      if (data == null || data === '') {
        throw ApiErrors.BadRequest('Нет данных для запроса');
      }

      if (id == null || id === '') {
        throw ApiErrors.BadRequest('Нет id поста');
      }

      const result = await this.aiService.deepseekRequestProfPere(id, data);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichProfPereAll(req, res, next) {
    try {
      const status = await this.aiService.enrichAllProfPere();

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichProfPereMissing(req, res, next) {
    try {
      const status = await this.aiService.enrichMissingProfPere();

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichProfPereCount(req, res, next) {
    try {
      const status = await this.aiService.enrichAllProfPere(this.parseEnrichCount(req.params.count));

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichPovKval(req, res, next) {
    try {
      const { data, id } = req.body;

      if (data == null || data === '') {
        throw ApiErrors.BadRequest('Нет данных для запроса');
      }

      if (id == null || id === '') {
        throw ApiErrors.BadRequest('Нет id поста');
      }

      const result = await this.aiService.deepseekRequestPovKval(id, data);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichPovKvalAll(req, res, next) {
    try {
      const status = await this.aiService.enrichAllPovKval();

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichPovKvalMissing(req, res, next) {
    try {
      const status = await this.aiService.enrichMissingPovKval();

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichPovKvalCount(req, res, next) {
    try {
      const status = await this.aiService.enrichAllPovKval(this.parseEnrichCount(req.params.count));

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichAttestaciya(req, res, next) {
    try {
      const { data, id } = req.body;

      if (data == null || data === '') {
        throw ApiErrors.BadRequest('Нет данных для запроса');
      }

      if (id == null || id === '') {
        throw ApiErrors.BadRequest('Нет id поста');
      }

      const result = await this.aiService.deepseekRequestAttestaciya(id, data);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichAttestaciyaAll(req, res, next) {
    try {
      const status = await this.aiService.enrichAllAttestaciya();

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichAttestaciyaMissing(req, res, next) {
    try {
      const status = await this.aiService.enrichMissingAttestaciya();

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async enrichAttestaciyaCount(req, res, next) {
    try {
      const status = await this.aiService.enrichAllAttestaciya(this.parseEnrichCount(req.params.count));

      return res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  parseEnrichCount(value) {
    const count = Number(value);
    if (!Number.isInteger(count) || count < 1) {
      throw ApiErrors.BadRequest('Количество должно быть целым числом от 1');
    }
    return count;
  }

  async getEnrichStatus(req, res, next) {
    try {
      return res.status(200).json({
        success: true,
        data: {
          'rab-spec': this.aiService.getStatus(),
          'prof-pere': this.aiService.getProfPereStatus(),
          'pov-kval': this.aiService.getPovKvalStatus(),
          attestaciya: this.aiService.getAttestaciyaStatus(),
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export default AiController;
