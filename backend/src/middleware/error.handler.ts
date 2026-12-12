import { AppError } from "../lib/AppError";
import { logger } from "../lib/logger";
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
	if (err instanceof AppError) {
		res
			.status(err.status)
			.json({ error: { code: err.code, message: err.message } });
		return;
	}
	if (err instanceof ZodError) {
		const message = err.issues
			.map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
			.join(";");
		res.status(400).json({ error: { code: "invalid request", message } });
		return;
	}
	logger.error(err);
	res
		.status(err.status)
		.json({ error: { code: "server error", message: "something went wrong" } });
};
