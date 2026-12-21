import express, { type Request, type Response } from "express";
import authRouter from "./modules/auth/auth.routes";
import { errorHandler } from "./middleware/error.handler";

const app = express();
app.use(express.json());

app.get("/health", (_req, res) => {
	res.status(200).json({ ok: true });
});

app.use("/auth", authRouter);

app.use(errorHandler);

export default app;
