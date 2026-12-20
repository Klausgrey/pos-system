import { AppError } from "../lib/AppError";
import { type userPayload } from "../modules/auth/auth.jwt";
import { type User } from "../modules/auth/auth.repo";
import { Request, Response, NextFunction, RequestHandler } from "express";

export function requireRole(...roles: User["role"][]): RequestHandler {
	return (_req: Request, res: Response, next: NextFunction) => {
		const user = res.locals.user as userPayload;

		if (!user) return next(new AppError(401, "UNAUTHORIZED", "not logged in"));

		if (!roles.includes(user.role))
			return next(new AppError(403, "FORBIDDEN", "you don't have permission"));

		next();
	};
}
