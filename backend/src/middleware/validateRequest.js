const { AppError } = require('./errorHandler');

function validateRequest(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      }));
      return next(new AppError('Validation failed', 400, details));
    }
    req[source] = result.data;
    return next();
  };
}

module.exports = validateRequest;
