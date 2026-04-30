import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  RegisterBody,
  LoginBody,
  RegisterResponse,
  LoginResponse,
  GetCurrentUserResponse,
} from "@workspace/api-zod";
import { hashPassword, signToken, verifyPassword } from "../lib/auth";
import { HttpError } from "../middlewares/error";
import { requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

router.post("/register", async (req, res, next) => {
  try {
    const body = RegisterBody.parse(req.body);
    const email = body.email.trim().toLowerCase();

    const [existing] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);

    if (existing) {
      throw new HttpError(409, "An account with that email already exists");
    }

    const passwordHash = await hashPassword(body.password);

    const [created] = await db
      .insert(usersTable)
      .values({
        name: body.name.trim(),
        email,
        passwordHash,
        role: "member",
      })
      .returning();

    const token = signToken({
      userId: created.id,
      email: created.email,
      role: created.role,
    });

    const payload = RegisterResponse.parse({
      token,
      user: {
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role,
        createdAt: created.createdAt,
      },
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const body = LoginBody.parse(req.body);
    const email = body.email.trim().toLowerCase();

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);

    if (!user) {
      throw new HttpError(401, "Invalid email or password");
    }

    const ok = await verifyPassword(body.password, user.passwordHash);
    if (!ok) {
      throw new HttpError(401, "Invalid email or password");
    }

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    const payload = LoginResponse.parse({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.userId;
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (!user) {
      throw new HttpError(404, "User not found");
    }

    const payload = GetCurrentUserResponse.parse({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

export default router;
