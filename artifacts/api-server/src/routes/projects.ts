import { Router, type IRouter } from "express";
import {
  db,
  projectsTable,
  projectMembersTable,
  tasksTable,
  usersTable,
} from "@workspace/db";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  CreateProjectBody,
  CreateProjectResponse,
  GetProjectParams,
  GetProjectResponse,
  UpdateProjectParams,
  UpdateProjectBody,
  UpdateProjectResponse,
  DeleteProjectParams,
  DeleteProjectResponse,
  ListProjectsResponse,
  ListProjectMembersParams,
  ListProjectMembersResponse,
  AddProjectMemberParams,
  AddProjectMemberBody,
  AddProjectMemberResponse,
  RemoveProjectMemberParams,
  RemoveProjectMemberResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { ensureProjectAccess, ensureProjectAdmin } from "../lib/access";
import { HttpError } from "../middlewares/error";

const router: IRouter = Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const userId = req.user!.userId;

    const memberRows = await db
      .select({
        projectId: projectMembersTable.projectId,
        role: projectMembersTable.role,
      })
      .from(projectMembersTable)
      .where(eq(projectMembersTable.userId, userId));

    if (memberRows.length === 0) {
      res.json([]);
      return;
    }

    const projectIds = memberRows.map((r) => r.projectId);
    const roleByProject = new Map(memberRows.map((r) => [r.projectId, r.role]));

    const projects = await db
      .select()
      .from(projectsTable)
      .where(inArray(projectsTable.id, projectIds))
      .orderBy(desc(projectsTable.updatedAt));

    const memberCounts = await db
      .select({
        projectId: projectMembersTable.projectId,
        count: sql<number>`count(*)::int`,
      })
      .from(projectMembersTable)
      .where(inArray(projectMembersTable.projectId, projectIds))
      .groupBy(projectMembersTable.projectId);

    const taskCounts = await db
      .select({
        projectId: tasksTable.projectId,
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${tasksTable.status} = 'done')::int`,
      })
      .from(tasksTable)
      .where(inArray(tasksTable.projectId, projectIds))
      .groupBy(tasksTable.projectId);

    const memberCountMap = new Map(
      memberCounts.map((c) => [c.projectId, c.count]),
    );
    const taskCountMap = new Map(
      taskCounts.map((c) => [c.projectId, c]),
    );

    const payload = ListProjectsResponse.parse(
      projects.map((p) => {
        const taskRow = taskCountMap.get(p.id);
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          ownerId: p.ownerId,
          memberCount: memberCountMap.get(p.id) ?? 0,
          taskCount: taskRow?.total ?? 0,
          completedTaskCount: taskRow?.completed ?? 0,
          myRole: roleByProject.get(p.id) ?? "member",
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        };
      }),
    );

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const body = CreateProjectBody.parse(req.body);
    const userId = req.user!.userId;

    const [project] = await db
      .insert(projectsTable)
      .values({
        name: body.name.trim(),
        description: body.description?.trim() || null,
        ownerId: userId,
      })
      .returning();

    await db.insert(projectMembersTable).values({
      projectId: project.id,
      userId,
      role: "admin",
    });

    const payload = CreateProjectResponse.parse({
      id: project.id,
      name: project.name,
      description: project.description,
      ownerId: project.ownerId,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get("/:projectId", async (req, res, next) => {
  try {
    const { projectId } = GetProjectParams.parse(req.params);
    const userId = req.user!.userId;
    const access = await ensureProjectAccess(projectId, userId);

    const [project] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, projectId))
      .limit(1);

    if (!project) throw new HttpError(404, "Project not found");

    const members = await db
      .select({
        userId: projectMembersTable.userId,
        projectId: projectMembersTable.projectId,
        role: projectMembersTable.role,
        joinedAt: projectMembersTable.joinedAt,
        name: usersTable.name,
        email: usersTable.email,
      })
      .from(projectMembersTable)
      .innerJoin(usersTable, eq(usersTable.id, projectMembersTable.userId))
      .where(eq(projectMembersTable.projectId, projectId))
      .orderBy(asc(projectMembersTable.joinedAt));

    const payload = GetProjectResponse.parse({
      id: project.id,
      name: project.name,
      description: project.description,
      ownerId: project.ownerId,
      myRole: access.role,
      members,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.patch("/:projectId", async (req, res, next) => {
  try {
    const { projectId } = UpdateProjectParams.parse(req.params);
    const body = UpdateProjectBody.parse(req.body);
    const userId = req.user!.userId;
    await ensureProjectAdmin(projectId, userId);

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (body.name !== undefined) updates["name"] = body.name.trim();
    if (body.description !== undefined)
      updates["description"] = body.description?.trim() || null;

    const [updated] = await db
      .update(projectsTable)
      .set(updates)
      .where(eq(projectsTable.id, projectId))
      .returning();

    const payload = UpdateProjectResponse.parse({
      id: updated.id,
      name: updated.name,
      description: updated.description,
      ownerId: updated.ownerId,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.delete("/:projectId", async (req, res, next) => {
  try {
    const { projectId } = DeleteProjectParams.parse(req.params);
    const userId = req.user!.userId;
    const access = await ensureProjectAdmin(projectId, userId);

    if (access.ownerId !== userId) {
      throw new HttpError(403, "Only the project owner can delete the project");
    }

    await db.delete(projectsTable).where(eq(projectsTable.id, projectId));

    const payload = DeleteProjectResponse.parse({ success: true });
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

// Members ----------------------------------------------------------------

router.get("/:projectId/members", async (req, res, next) => {
  try {
    const { projectId } = ListProjectMembersParams.parse(req.params);
    const userId = req.user!.userId;
    await ensureProjectAccess(projectId, userId);

    const members = await db
      .select({
        userId: projectMembersTable.userId,
        projectId: projectMembersTable.projectId,
        role: projectMembersTable.role,
        joinedAt: projectMembersTable.joinedAt,
        name: usersTable.name,
        email: usersTable.email,
      })
      .from(projectMembersTable)
      .innerJoin(usersTable, eq(usersTable.id, projectMembersTable.userId))
      .where(eq(projectMembersTable.projectId, projectId))
      .orderBy(asc(projectMembersTable.joinedAt));

    const payload = ListProjectMembersResponse.parse(members);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post("/:projectId/members", async (req, res, next) => {
  try {
    const { projectId } = AddProjectMemberParams.parse(req.params);
    const body = AddProjectMemberBody.parse(req.body);
    const actorId = req.user!.userId;
    await ensureProjectAdmin(projectId, actorId);

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, body.userId))
      .limit(1);

    if (!user) throw new HttpError(404, "User not found");

    const [existing] = await db
      .select()
      .from(projectMembersTable)
      .where(
        and(
          eq(projectMembersTable.projectId, projectId),
          eq(projectMembersTable.userId, body.userId),
        ),
      )
      .limit(1);

    if (existing) {
      throw new HttpError(409, "User is already a member of this project");
    }

    const [member] = await db
      .insert(projectMembersTable)
      .values({
        projectId,
        userId: body.userId,
        role: body.role,
      })
      .returning();

    const payload = AddProjectMemberResponse.parse({
      userId: member.userId,
      projectId: member.projectId,
      role: member.role,
      joinedAt: member.joinedAt,
      name: user.name,
      email: user.email,
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.delete("/:projectId/members/:userId", async (req, res, next) => {
  try {
    const { projectId, userId: removeUserId } =
      RemoveProjectMemberParams.parse(req.params);
    const actorId = req.user!.userId;
    const access = await ensureProjectAdmin(projectId, actorId);

    if (removeUserId === access.ownerId) {
      throw new HttpError(400, "The project owner cannot be removed");
    }

    await db
      .delete(projectMembersTable)
      .where(
        and(
          eq(projectMembersTable.projectId, projectId),
          eq(projectMembersTable.userId, removeUserId),
        ),
      );

    const payload = RemoveProjectMemberResponse.parse({ success: true });
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

export default router;
