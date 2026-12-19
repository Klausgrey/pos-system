import * as bcrypt from "bcrypt";
import { pool } from "./pool";
import { email } from "zod";

async function seed() {
	const client = await pool.connect();
	try {
		await client.query("BEGIN");
		const password = "12345678";
		const pin = "1234";
		const password_hash = await bcrypt.hash(password, 10);
		const pin_hash = await bcrypt.hash(pin, 10);

		// await client.query(
		// 	`
		// insert into users (name, email, role, password_hash, pin_hash)
		// values ($1, $2, $3, $4, $5)
		// on conflict do nothing

		// 	`,
		// 	["Alice", "alice@gmail.com", "ADMIN", password_hash, pin_hash],
		// );

		// console.log("Alice created");

		// await client.query(
		// 	`
		// insert into users (name, email, role, password_hash, pin_hash)
		// values ($1, $2, $3, $4, $5)
		// on conflict do nothing
		// `,
		// 	["James", "james@gmail.com", "SUPERVISOR", password_hash, pin_hash],
		// );

		// console.log("James SUPERVISOR");

		// await client.query(
		// 	`
		// insert into users (name, email, role, password_hash, pin_hash)
		// values ($1, $2, $3, $4, $5)
		// on conflict do nothing
		// `,
		// 	["Kemi", "kemi@gmail.com", "CASHIER", password_hash, pin_hash],
		// );

		// console.log("Kemi CASHIER");

		const users = [
			{ name: "Alice", email: "alice@gmail.com", role: "ADMIN" },
			{ name: "James", email: "james@gmail.com", role: "SUPERVISOR" },
			{ name: "Kemi", email: "kemi@gmail.com", role: "CASHIER" },
		];

		for (let user of users) {
			const result = await client.query(
				`
			insert into users (name, email, role, password_hash, pin_hash)
			values ($1, $2, $3, $4, $5)
			on conflict do nothing
				`,
				[user.name, user.email, user.role, password_hash, pin_hash],
			);

			console.log(`name:${user.name}, role:${user.role} created`);
			if (!result.rowCount) console.log("no tables changed");
		}

		await client.query("COMMIT");
		console.log("Done");
	} catch (err) {
		await client.query("ROLLBACK");
		throw err;
	} finally {
		client.release();
	}
}

seed()
	.catch((error) => {
		console.error(error);
		process.exit(1);
	})
	.finally(async () => {
		await pool.end();
	});
