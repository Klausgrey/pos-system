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
	const result = await pool.query(
		`select * from users where id = $1 `,
		[id],
	);
	return result.rows[0];
}
