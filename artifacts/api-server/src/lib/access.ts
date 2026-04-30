import { db, projectMembersTable, projectsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { HttpError } from "../middlewares/error";

export type ProjectAccess = {
  projectId: number;
  role: "admin" | "member";
  ownerId: number;
};

export async function ensureProjectAccess(
  projectId: number,
  userId: number,
): Promise<ProjectAccess> {
  const [project] = await db
    .select({ id: projectsTable.id, ownerId: projectsTable.ownerId })
    .from(projectsTable)
    .where(eq(projectsTable.id, projectId))
    .limit(1);

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  const [membership] = await db
    .select({ role: projectMembersTable.role })
    .from(projectMembersTable)
    .where(
      and(
        eq(projectMembersTable.projectId, projectId),
        eq(projectMembersTable.userId, userId),
      ),
    )
    .limit(1);

  if (!membership) {
    throw new HttpError(403, "You are not a member of this project");
  }

  return {
    projectId,
    role: membership.role,
    ownerId: project.ownerId,
  };
}

export async function ensureProjectAdmin(
  projectId: number,
  userId: number,
): Promise<ProjectAccess> {
  const access = await ensureProjectAccess(projectId, userId);
  if (access.role !== "admin") {
    throw new HttpError(403, "Admin role required for this action");
  }
  return access;
}
