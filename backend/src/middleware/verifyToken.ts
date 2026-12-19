import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../modules/auth/auth.jwt";
import { AppError } from "../lib/AppError";

export function verifyJwtToken(
	req: Request,
	res: Response,
	next: NextFunction,
) {
	try {
		const auth = req.headers["authorization"];
		if (!auth)
			throw new AppError(401, "UNAUTHORIZED", "token was not provided");

		const [schema, token] = auth.split(" ");
		if (schema !== "Bearer" || !token)
			throw new AppError(401, "UNAUTHORIZED", "invalid token format");

		res.locals.user = verifyToken(token);
		next();
	} catch (error) {
		next(new AppError(401, "invalid token or expired token", "UNAUTHORIZED"));
	}
}
