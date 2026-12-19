import * as authService from "./auth.service";
import { RequestHandler } from "express";

export const loginUser: RequestHandler = async (req, res) => {
	const { email, password } = req.body;
	const data = await authService.loginUser(email, password);
	res.status(200).json({ message: "user logged in successfully", data });
};
export const getUser: RequestHandler = async (req, res) => {
	const data = await authService.getMe();
	res.status(200).json({ message: "user", data });
};
