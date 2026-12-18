import * as bcrypt from "bcrypt";
import { pool } from "./pool";

async function seed() {
	const client = await pool.connect();
	try {
		await client.query("BEGIN");
		const password = "12345678";
		const pin = "1234";
		const password_hash = await bcrypt.hash(password, 10);
		const pin_hash = await bcrypt.hash(pin, 10);

		await client.query(
			`
			insert into users (name, email, role, password_hash, pin_hash)
			values ($1, $2, $3, $4, $5)
			`,
			["Alice", "alice@gmail.con", "ADMIN", password_hash, pin_hash],
		);

		console.log("Alice created");

		await client.query(
			`
		insert into users (name, email, role, password_hash, pin_hash)
		values ($1, $2, $3, $4, $5)
		`,
			["James", "james@gmail.con", "SUPERVISOR", password_hash, pin_hash],
		);

		console.log("James SUPERVISOR");

		await client.query(
			`
		insert into users (name, email, role, password_hash, pin_hash)
		values ($1, $2, $3, $4, $5)
		`,
			["Kemi", "kemi@gmail.con", "CASHIER", password_hash, pin_hash],
		);

		console.log("James CASHIER");

		await client.query("COMMIT");
	} catch (err) {
		await client.query("ROLLBACK");
		console.error(err);
		throw err;
	} finally {
		client.release();
	}
}

seed().catch((error) => {
	console.error(error);
	process.exit(1);
});
