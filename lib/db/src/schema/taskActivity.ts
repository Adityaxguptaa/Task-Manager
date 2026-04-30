import {
  pgTable,
  serial,
  integer,
  timestamp,
  pgEnum,
  varchar,
  index,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { tasksTable } from "./tasks";
import { projectsTable } from "./projects";
import { taskStatusEnum } from "./tasks";

export const activityActionEnum = pgEnum("activity_action", [
  "created",
  "status_changed",
  "assigned",
  "completed",
]);

export const taskActivityTable = pgTable(
  "task_activity",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id")
      .notNull()
      .references(() => tasksTable.id, { onDelete: "cascade" }),
    projectId: integer("project_id")
      .notNull()
      .references(() => projectsTable.id, { onDelete: "cascade" }),
    actorId: integer("actor_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    action: activityActionEnum("action").notNull(),
    status: taskStatusEnum("status"),
    snapshotTitle: varchar("snapshot_title", { length: 200 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    projectIdx: index("task_activity_project_idx").on(t.projectId),
    createdAtIdx: index("task_activity_created_at_idx").on(t.createdAt),
  }),
);

export type TaskActivityRow = typeof taskActivityTable.$inferSelect;
export type InsertTaskActivity = typeof taskActivityTable.$inferInsert;
