import { findUserByEmail, type User, getUser, findUserById } from "./auth.repo";
import { AppError } from "../../lib/AppError";
import { logger } from "../../lib/logger";
import * as bcrypt from "bcrypt";
import { signToken } from "./auth.jwt";

interface loginResult {
	token: string;
	user: { id: string; name: string; email: string; role: User["role"] };
}

export async function loginUser(
	email: string,
	password: string,
): Promise<loginResult> {
	const secret = process.env.JWT_SECRET;
	if (!secret) throw new Error("jwt secret wasnt provided");
	const user = await findUserByEmail(email);
	if (!user) {
		logger.warn({ email, reason: "user_not_found" }, "login_failed");
		throw new AppError(401, "UNAUTHORIZED", "invalid email or password");
	}

	if (!user.is_active) {
		logger.warn({ email, reason: "account_disabled" }, "login_failed");
		throw new AppError(403, "FORBIDDEN", "account inactive");
	}

	const match = await bcrypt.compare(password, user.password_hash);
	if (!match) {
		logger.warn({ email, reason: "invalid_password" }, "login_failed");
		throw new AppError(401, "UNAUTHORIZED", "invalid email or password");
	}

	const payload = {
		sub: user.id,
		role: user.role,
	};

	const token = signToken(payload);

	return {
		token,
		user: {
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
		},
	};
}

export async function getMe() {
	return await getUser();
}

export async function verifyPin(id: string, pin: string): Promise<void> {
	const user = await findUserById(id);
	if (!user) {
		logger.warn({ id, reason: "id_not_found" }, "unlock_failed");
		throw new AppError(401, "UNAUTHORIZED", "id not found");
	}
	const match = await bcrypt.compare(pin, user.pin_hash);
	if (!match) {
		logger.warn({ id, reason: "wrong_pin" }, "unlock_failed");
		throw new AppError(401, "UNAUTHORIZED", "incorrect pin");
	}
	if (!user.is_active) {
		logger.warn({ id, reason: "account_disabled" }, "unlock_failed");
		throw new AppError(403, "FORBIDDEN", "account inactive");
	}
}
