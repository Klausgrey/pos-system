import pg from "pg";
import "dotenv/config";

pg.types.setTypeParser(pg.types.builtins.INT8, (values) => Number(values));

export const pool = new pg.Pool({
	connectionString: process.env.DATABASE_URL,
	max: 10,
});

pool.on("error", (err) => {
	console.error("idle database connetion closed", err.message);
});

export type Db = pg.Pool | pg.PoolClient;
