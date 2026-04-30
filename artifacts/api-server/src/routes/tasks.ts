import { Router, type IRouter } from "express";
import {
  db,
  tasksTable,
  usersTable,
  projectMembersTable,
  taskActivityTable,
} from "@workspace/db";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  CreateTaskBody,
  CreateTaskResponse,
  GetTaskParams,
  GetTaskResponse,
  UpdateTaskParams,
  UpdateTaskBody,
  UpdateTaskResponse,
  DeleteTaskParams,
  DeleteTaskResponse,
  ListProjectTasksParams,
  ListProjectTasksQueryParams,
  ListProjectTasksResponse,
  ListMyTasksQueryParams,
  ListMyTasksResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { ensureProjectAccess } from "../lib/access";
import { HttpError } from "../middlewares/error";

const router: IRouter = Router();

router.use(requireAuth);

async function loadTaskWithAssignee(taskId: number) {
  const rows = await db
    .select({
      id: tasksTable.id,
      projectId: tasksTable.projectId,
      title: tasksTable.title,
      description: tasksTable.description,
      status: tasksTable.status,
      priority: tasksTable.priority,
      assigneeId: tasksTable.assigneeId,
      assigneeName: usersTable.name,
      createdById: tasksTable.createdById,
      dueDate: tasksTable.dueDate,
      createdAt: tasksTable.createdAt,
      updatedAt: tasksTable.updatedAt,
    })
    .from(tasksTable)
    .leftJoin(usersTable, eq(usersTable.id, tasksTable.assigneeId))
    .where(eq(tasksTable.id, taskId))
    .limit(1);

  return rows[0];
}

// GET /tasks/projects/:projectId — alias under /projects too
// We'll register the project-scoped route inside projects router via app composition.

router.get("/", async (req, res, next) => {
  try {
    const userId = req.user!.userId;
    const params = ListMyTasksQueryParams.parse(req.query);

    const conditions = [eq(tasksTable.assigneeId, userId)];
    if (params.status) {
      conditions.push(eq(tasksTable.status, params.status));
    }

    const rows = await db
      .select({
        id: tasksTable.id,
        projectId: tasksTable.projectId,
        title: tasksTable.title,
        description: tasksTable.description,
        status: tasksTable.status,
        priority: tasksTable.priority,
        assigneeId: tasksTable.assigneeId,
        assigneeName: usersTable.name,
        createdById: tasksTable.createdById,
        dueDate: tasksTable.dueDate,
        createdAt: tasksTable.createdAt,
        updatedAt: tasksTable.updatedAt,
      })
      .from(tasksTable)
      .leftJoin(usersTable, eq(usersTable.id, tasksTable.assigneeId))
      .where(and(...conditions))
      .orderBy(desc(tasksTable.updatedAt));

    const payload = ListMyTasksResponse.parse(rows);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const body = CreateTaskBody.parse(req.body);
    const userId = req.user!.userId;
    await ensureProjectAccess(body.projectId, userId);

    if (body.assigneeId != null) {
      const [member] = await db
        .select()
        .from(projectMembersTable)
        .where(
          and(
            eq(projectMembersTable.projectId, body.projectId),
            eq(projectMembersTable.userId, body.assigneeId),
          ),
        )
        .limit(1);
      if (!member) {
        throw new HttpError(400, "Assignee must be a member of the project");
      }
    }

    const [created] = await db
      .insert(tasksTable)
      .values({
        projectId: body.projectId,
        title: body.title.trim(),
        description: body.description?.trim() || null,
        status: body.status ?? "todo",
        priority: body.priority ?? "medium",
        assigneeId: body.assigneeId ?? null,
        createdById: userId,
        dueDate: body.dueDate ?? null,
      })
      .returning();

    await db.insert(taskActivityTable).values({
      taskId: created.id,
      projectId: created.projectId,
      actorId: userId,
      action: "created",
      status: created.status,
      snapshotTitle: created.title,
    });

    const full = await loadTaskWithAssignee(created.id);
    const payload = CreateTaskResponse.parse(full);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get("/:taskId", async (req, res, next) => {
  try {
    const { taskId } = GetTaskParams.parse(req.params);
    const userId = req.user!.userId;
    const task = await loadTaskWithAssignee(taskId);
    if (!task) throw new HttpError(404, "Task not found");
    await ensureProjectAccess(task.projectId, userId);
    res.json(GetTaskResponse.parse(task));
  } catch (err) {
    next(err);
  }
});

router.patch("/:taskId", async (req, res, next) => {
  try {
    const { taskId } = UpdateTaskParams.parse(req.params);
    const body = UpdateTaskBody.parse(req.body);
    const userId = req.user!.userId;

    const existing = await loadTaskWithAssignee(taskId);
    if (!existing) throw new HttpError(404, "Task not found");
    await ensureProjectAccess(existing.projectId, userId);

    if (body.assigneeId != null) {
      const [member] = await db
        .select()
        .from(projectMembersTable)
        .where(
          and(
            eq(projectMembersTable.projectId, existing.projectId),
            eq(projectMembersTable.userId, body.assigneeId),
          ),
        )
        .limit(1);
      if (!member) {
        throw new HttpError(400, "Assignee must be a member of the project");
      }
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (body.title !== undefined) updates["title"] = body.title.trim();
    if (body.description !== undefined)
      updates["description"] = body.description?.trim() || null;
    if (body.status !== undefined) updates["status"] = body.status;
    if (body.priority !== undefined) updates["priority"] = body.priority;
    if (body.assigneeId !== undefined)
      updates["assigneeId"] = body.assigneeId ?? null;
    if (body.dueDate !== undefined) updates["dueDate"] = body.dueDate ?? null;

    const [updated] = await db
      .update(tasksTable)
      .set(updates)
      .where(eq(tasksTable.id, taskId))
      .returning();

    if (body.status !== undefined && body.status !== existing.status) {
      await db.insert(taskActivityTable).values({
        taskId: updated.id,
        projectId: updated.projectId,
        actorId: userId,
        action: body.status === "done" ? "completed" : "status_changed",
        status: updated.status,
        snapshotTitle: updated.title,
      });
    } else if (
      body.assigneeId !== undefined &&
      body.assigneeId !== existing.assigneeId
    ) {
      await db.insert(taskActivityTable).values({
        taskId: updated.id,
        projectId: updated.projectId,
        actorId: userId,
        action: "assigned",
        status: updated.status,
        snapshotTitle: updated.title,
      });
    }

    const full = await loadTaskWithAssignee(updated.id);
    res.json(UpdateTaskResponse.parse(full));
  } catch (err) {
    next(err);
  }
});

router.delete("/:taskId", async (req, res, next) => {
  try {
    const { taskId } = DeleteTaskParams.parse(req.params);
    const userId = req.user!.userId;

    const existing = await loadTaskWithAssignee(taskId);
    if (!existing) throw new HttpError(404, "Task not found");
    await ensureProjectAccess(existing.projectId, userId);

    await db.delete(tasksTable).where(eq(tasksTable.id, taskId));
    res.json(DeleteTaskResponse.parse({ success: true }));
  } catch (err) {
    next(err);
  }
});

// Project-scoped task list, mounted under /projects/:projectId/tasks
export const projectTasksRouter: IRouter = Router({ mergeParams: true });
projectTasksRouter.use(requireAuth);

projectTasksRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = ListProjectTasksParams.parse(req.params);
    const query = ListProjectTasksQueryParams.parse(req.query);
    const userId = req.user!.userId;
    await ensureProjectAccess(projectId, userId);

    const conditions = [eq(tasksTable.projectId, projectId)];
    if (query.status) {
      conditions.push(eq(tasksTable.status, query.status));
    }
    if (query.assignedToMe) {
      conditions.push(eq(tasksTable.assigneeId, userId));
    }

    const rows = await db
      .select({
        id: tasksTable.id,
        projectId: tasksTable.projectId,
        title: tasksTable.title,
        description: tasksTable.description,
        status: tasksTable.status,
        priority: tasksTable.priority,
        assigneeId: tasksTable.assigneeId,
        assigneeName: usersTable.name,
        createdById: tasksTable.createdById,
        dueDate: tasksTable.dueDate,
        createdAt: tasksTable.createdAt,
        updatedAt: tasksTable.updatedAt,
      })
      .from(tasksTable)
      .leftJoin(usersTable, eq(usersTable.id, tasksTable.assigneeId))
      .where(and(...conditions))
      .orderBy(asc(tasksTable.status), desc(tasksTable.priority));

    res.json(ListProjectTasksResponse.parse(rows));
  } catch (err) {
    next(err);
  }
});

export default router;
