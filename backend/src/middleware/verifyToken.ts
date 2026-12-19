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

		if (auth.split(" ")[0] == "Bearer") {
			const token = auth.split(" ")[1];
			if (!token)
				throw new AppError(401, "UNAUTHORIZED", "invalid token format");
			const payload = verifyToken(token);
			res.locals.user = payload
		}

		next();
	} catch (error) {
		next(new AppError(401, "invalid token or expired token", "UNAUTHORIZED"));
	}
}
