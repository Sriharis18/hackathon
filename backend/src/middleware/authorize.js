const { AppError } = require('./errorHandler');

function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role_name)) {
      return next(
        new AppError(
          `Forbidden: role '${req.user.role_name}' is not authorised for this action.`,
          403
        )
      );
    }
    return next();
  };
}

module.exports = authorize;
