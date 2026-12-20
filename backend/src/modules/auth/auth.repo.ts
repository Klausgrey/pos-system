import { pool } from "../../db/pool";

export interface User {
	id: string;
	name: string;
	email: string;
	role: "CASHIER" | "SUPERVISOR" | "ADMIN";
	password_hash: string;
	pin_hash: string;
	failed_pin_attempts: number;
	locked_until: Date | null;
	is_active: boolean;
	created_at: Date;
}

export async function findUserByEmail(
	email: string,
): Promise<User | undefined> {
	const result = await pool.query<User>(
		`select * from users where lower(email) = lower($1)`,
		[email],
	);
	return result.rows[0];
}

export async function getUser() {
	const result = await pool.query<User>(
		`select id, name, email, role from users`,
	);
	return result.rows[0];
}

export async function findUserById(id: string): Promise<User | undefined> {
	const result = await pool.query(`select * from users where id = $1 `, [id]);
	return result.rows[0];
}

export async function recordFailedPin(id: string): Promise<number> {
	const result = await pool.query(
		`update users set failed_pin_attempts = failed_pin_attempts + 1 where id = $1 returning failed_pin_attempts`,
		[id],
	);
	return result.rows[0];
}

export async function lockUser(id: string): Promise<void> {
	const result = await pool.query(
		`update users set locked_until = now() + interval '15 minutes', failed_pin_attempts = 0 where id = $1`,
		[id],
	);
}

export async function resetPinAttempts(id: string): Promise<User | undefined> {
	const result = await pool.query(
		`update users set failed_attempts = 0, locked_until = null where id = $1`,
		[id],
	);
	return result.rows[0];
}
