import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { asc } from "drizzle-orm";
import { ListUsersResponse } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/", requireAuth, async (_req, res, next) => {
  try {
    const rows = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        role: usersTable.role,
        createdAt: usersTable.createdAt,
      })
      .from(usersTable)
      .orderBy(asc(usersTable.name));

    const payload = ListUsersResponse.parse(rows);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

export default router;
