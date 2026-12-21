import { userPayload } from "./auth.jwt";
import * as authService from "./auth.service";
import { RequestHandler } from "express";

export const loginUser: RequestHandler = async (req, res) => {
	const { email, password } = req.body;
	const data = await authService.loginUser(email, password);
	res.status(200).json({ message: "user logged in successfully", data });
};
export const getUser: RequestHandler = async (_req, res) => {
	const data = await authService.getMe();
	res.status(200).json({ message: "user", data });
};
export const pinLogin: RequestHandler = async (req, res) => {
	const user = res.locals.user as userPayload;
	const { pin } = req.body;
	await authService.pinLogin(user.sub, pin);
	res.status(200).json({ message: "logged in" });
};
export const approve: RequestHandler = async (req, res) => {
	const { supervisorId, pin, action } = req.body;
	const data = await authService.approve(
		res.locals.user,
		supervisorId,
		pin,
		action,
	);
	res.status(200).json({ message: "token generated", data });
};
