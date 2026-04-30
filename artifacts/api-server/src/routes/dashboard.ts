import { Router, type IRouter } from "express";
import {
  db,
  tasksTable,
  usersTable,
  projectMembersTable,
  projectsTable,
  taskActivityTable,
} from "@workspace/db";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  GetDashboardResponse,
  GetRecentActivityResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const userId = req.user!.userId;

    const memberships = await db
      .select({ projectId: projectMembersTable.projectId })
      .from(projectMembersTable)
      .where(eq(projectMembersTable.userId, userId));

    const projectIds = memberships.map((m) => m.projectId);
    const totalProjects = projectIds.length;

    if (projectIds.length === 0) {
      res.json(
        GetDashboardResponse.parse({
          totalTasks: 0,
          completedTasks: 0,
          overdueTasks: 0,
          dueSoonTasks: 0,
          totalProjects: 0,
          statusBreakdown: { todo: 0, inProgress: 0, done: 0 },
          priorityBreakdown: { low: 0, medium: 0, high: 0 },
          upcomingTasks: [],
        }),
      );
      return;
    }

    // All tasks across user's projects
    const counts = await db
      .select({
        status: tasksTable.status,
        priority: tasksTable.priority,
        count: sql<number>`count(*)::int`,
      })
      .from(tasksTable)
      .where(inArray(tasksTable.projectId, projectIds))
      .groupBy(tasksTable.status, tasksTable.priority);

    const status = { todo: 0, inProgress: 0, done: 0 };
    const priority = { low: 0, medium: 0, high: 0 };
    let totalTasks = 0;

    for (const row of counts) {
      totalTasks += row.count;
      if (row.status === "todo") status.todo += row.count;
      if (row.status === "in_progress") status.inProgress += row.count;
      if (row.status === "done") status.done += row.count;
      if (row.priority === "low") priority.low += row.count;
      if (row.priority === "medium") priority.medium += row.count;
      if (row.priority === "high") priority.high += row.count;
    }

    const now = new Date();
    const soon = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 3);

    const [overdueRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(tasksTable)
      .where(
        and(
          inArray(tasksTable.projectId, projectIds),
          eq(tasksTable.assigneeId, userId),
          sql`${tasksTable.status} <> 'done'`,
          sql`${tasksTable.dueDate} is not null`,
          sql`${tasksTable.dueDate} < ${now.toISOString()}`,
        ),
      );

    const [dueSoonRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(tasksTable)
      .where(
        and(
          inArray(tasksTable.projectId, projectIds),
          eq(tasksTable.assigneeId, userId),
          sql`${tasksTable.status} <> 'done'`,
          sql`${tasksTable.dueDate} is not null`,
          sql`${tasksTable.dueDate} >= ${now.toISOString()}`,
          sql`${tasksTable.dueDate} <= ${soon.toISOString()}`,
        ),
      );

    const upcoming = await db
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
      .where(
        and(
          inArray(tasksTable.projectId, projectIds),
          eq(tasksTable.assigneeId, userId),
          sql`${tasksTable.status} <> 'done'`,
        ),
      )
      .orderBy(
        sql`${tasksTable.dueDate} asc nulls last`,
        desc(tasksTable.priority),
      )
      .limit(8);

    const completedTasks = status.done;

    const payload = GetDashboardResponse.parse({
      totalTasks,
      completedTasks,
      overdueTasks: overdueRow?.count ?? 0,
      dueSoonTasks: dueSoonRow?.count ?? 0,
      totalProjects,
      statusBreakdown: status,
      priorityBreakdown: priority,
      upcomingTasks: upcoming,
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get("/activity", async (req, res, next) => {
  try {
    const userId = req.user!.userId;

    const memberships = await db
      .select({ projectId: projectMembersTable.projectId })
      .from(projectMembersTable)
      .where(eq(projectMembersTable.userId, userId));

    const projectIds = memberships.map((m) => m.projectId);
    if (projectIds.length === 0) {
      res.json([]);
      return;
    }

    const rows = await db
      .select({
        id: taskActivityTable.id,
        taskId: taskActivityTable.taskId,
        taskTitle: taskActivityTable.snapshotTitle,
        projectId: taskActivityTable.projectId,
        projectName: projectsTable.name,
        action: taskActivityTable.action,
        actorName: usersTable.name,
        status: taskActivityTable.status,
        createdAt: taskActivityTable.createdAt,
      })
      .from(taskActivityTable)
      .innerJoin(usersTable, eq(usersTable.id, taskActivityTable.actorId))
      .innerJoin(
        projectsTable,
        eq(projectsTable.id, taskActivityTable.projectId),
      )
      .where(inArray(taskActivityTable.projectId, projectIds))
      .orderBy(desc(taskActivityTable.createdAt))
      .limit(20);

    res.json(GetRecentActivityResponse.parse(rows));
  } catch (err) {
    next(err);
  }
});

export default router;
