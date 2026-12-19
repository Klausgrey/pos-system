import jwt from "jsonwebtoken";
import { type User } from "./auth.repo";

const secret = process.env.JWT_SECRET;
if (!secret) throw new Error("jwt secret wasn't provided");

const JWT_SECRET: string = secret;

export interface userPayload {
	sub: string;
	role: User["role"];
}

export function signToken(payload: userPayload): string {
	return jwt.sign(payload, JWT_SECRET, { expiresIn: "30d" });
}

export function verifyToken(token: string): userPayload {
	return jwt.verify(token, JWT_SECRET) as userPayload;
}
