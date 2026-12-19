const aiService = require('../services/aiService');
const { success } = require('../utils/responseHandler');

async function analyseRequest(req, res, next) {
  try {
    const { prompt } = req.body;
    const analysis = await aiService.analyseNaturalLanguageRequest(prompt, req.user);
    return success(res, analysis, 'AI request analysis completed');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  analyseRequest,
};
