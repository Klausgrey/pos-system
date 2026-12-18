import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import pg from "pg";
const { Pool, types } = pg;

types.setTypeParser(types.builtins.INT8, (values: string) => Number(values));

// const connectionString = process.env.DATABASE_URL;

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
if (!pool) {
	throw new Error("a database url wasnt provided on the .env file");
}
const MIGRATIONS_DIR = path.resolve(process.cwd(), "db/migrations");

async function migrate() {
	await pool.query(`create table if not exists schema_migrations (
		filename text primary key,
		applied_at timestamptz not null default now()
		)`);

	const entires = await fs.readdir(MIGRATIONS_DIR);
	const migrationFiles = entires.filter((file) => file.endsWith(".sql")).sort();
	const { rows } = await pool.query<{ filename: string }>(
		`select filename from schema_migrations`,
	);
	const applied = new Set(rows.map((row) => row.filename));

	for (const filename of migrationFiles) {
		if (applied.has(filename)) continue;

		const filePath = path.join(MIGRATIONS_DIR, filename);
		const sql = await fs.readFile(filePath, "utf-8");

		const client = await pool.connect();

		try {
			console.log(`applying migrations: ${filename}...`);
			await client.query("BEGIN");
			await client.query(sql);
			await client.query(`insert into schema_migrations values ($1)`, [
				filename,
			]);
			await client.query("COMMIT");
			console.log(`applied: ${filename}...`);
		} catch (err) {
			await client.query("ROLLBACK");
			console.error(`failed on ${filename} - rolled back`, err);
		} finally {
			client.release();
		}
	}

	console.log("all migrations are done and up to date");
}

migrate()
	.catch((err) => {
		console.error("migration error", err);
		process.exitCode = 1;
	})
	.finally(async () => {
		await pool.end();
	});
