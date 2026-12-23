import { type Db } from "../../db/pool";

export type auditAction =
	"LINE_VOIDED" | "SALE_VOIDED" | "PRICE_CHANGED" | "DISCOUNT_APPROVED";

export interface auditInput {
	userId: string;
	action: auditAction;
	entity: string;
	entityId: string;
	details?: Record<string, unknown>;
}

export async function writeAudit(db: Db, input: auditInput): Promise<void> {
	await db.query(
		`insert into audit_log (user_id, action, entity, entity_id, details)
		values ($1,$2,$3,$4,$5)`,
		[
			input.userId,
			input.action,
			input.entity,
			input.entityId,
			JSON.stringify(input.details ?? {}),
		],
	);
}
