import type { Request, Response, NextFunction } from "express";
import { logger } from "../logger/logger.ts";
import type { AppError } from "./AppError.ts";
import { sanitizeData } from "../logger/sanitize.ts";

export function errorHandler(
  err: AppError & { status?: number; type?: string },
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Invalid JSON request body",
    });
  }

  const operational = err.isOperational;

  logger.error(err.message, {
    statusCode: err.statusCode,
    stack: err.stack,
    operational: operational,
    body: sanitizeData(req.body),
    correlationId: req.correlationId,
  });

  if (operational) {
    return res.status(err.statusCode).json({
      error: err.message,
    });
  }
  return res.status(500).json({
    error: "Something went wrong",
  });
}
