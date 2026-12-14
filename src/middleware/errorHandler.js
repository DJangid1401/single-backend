import { renderError } from "../views/apiResponse.js";

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req, res) {
  return renderError(res, 404, "Not Found", `Route ${req.method} ${req.originalUrl} does not exist`);
}

export function errorHandler(err, _req, res, _next) {
  if (err?.name === "ValidationError") {
    return renderError(res, 400, "Schema Validation Error", err.message);
  }

  if (err?.name === "CastError") {
    return renderError(res, 400, "Invalid Identifier", `Invalid value for ${err.path}: ${err.value}`);
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    return renderError(
      res,
      409,
      "Duplicate Record",
      `Duplicate value for unique field(s): ${fields.join(", ")}`,
    );
  }

  const status = err.statusCode || err.status || 500;
  return renderError(
    res,
    status,
    status >= 500 ? "Internal Server Error" : "Request Error",
    err.message || "Unexpected error",
  );
}
