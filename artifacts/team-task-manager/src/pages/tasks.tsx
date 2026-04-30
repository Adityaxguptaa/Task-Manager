import { useState, useMemo } from "react";
import { Link } from "wouter";
import { AppLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useListMyTasks, getListMyTasksQueryKey, TaskStatus } from "@workspace/api-client-react";
import { Loader2, CheckSquare, Clock, ArrowRight } from "lucide-react";
import { format, isPast, isToday, isTomorrow } from "date-fns";

export default function Tasks() {
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all">("all");

  const { data: tasks, isLoading } = useListMyTasks(undefined, {
    query: { queryKey: getListMyTasksQueryKey() },
  });

  const filteredTasks = useMemo(() => {
    if (!tasks) return [];
    if (statusFilter === "all") return tasks;
    return tasks.filter(t => t.status === statusFilter);
  }, [tasks, statusFilter]);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'low': return 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300';
      case 'medium': return 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300';
      case 'high': return 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'todo': return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
      case 'in_progress': return 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300';
      case 'done': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const formatDueDate = (dateStr: string) => {
    const date = new Date(dateStr);
    let colorClass = "text-muted-foreground";
    
    if (isPast(date) && !isToday(date)) {
      colorClass = "text-red-500 font-medium";
    } else if (isToday(date) || isTomorrow(date)) {
      colorClass = "text-amber-500 font-medium";
    }
    
    return <span className={`flex items-center gap-1 text-sm ${colorClass}`}><Clock size={14} /> {format(date, 'MMM d, yyyy')}</span>;
  };

  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">My Tasks</h1>
            <p className="text-muted-foreground mt-2">All tasks assigned to you across all projects.</p>
          </div>
          <div className="w-full sm:w-48">
            <Select value={statusFilter} onValueChange={(val) => setStatusFilter(val as TaskStatus | "all")}>
              <SelectTrigger data-testid="select-filter-status">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="todo">To Do</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="done">Done</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="animate-spin text-primary w-8 h-8" />
          </div>
        ) : !tasks || tasks.length === 0 ? (
          <div className="text-center py-16 bg-muted/20 rounded-xl border border-dashed">
            <CheckSquare className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium">No tasks assigned to you</h3>
            <p className="text-muted-foreground mt-2 max-w-sm mx-auto">
              You're all caught up! Tasks assigned to you across any project will appear here.
            </p>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="text-center py-16 bg-muted/20 rounded-xl border border-dashed">
            <h3 className="text-lg font-medium">No matching tasks</h3>
            <p className="text-muted-foreground mt-2 max-w-sm mx-auto">
              You don't have any tasks matching the current filter.
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredTasks.map(task => (
              <Card key={task.id} className="hover:border-primary/30 transition-colors" data-testid={`card-my-task-${task.id}`}>
                <CardContent className="p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge className={`${getStatusColor(task.status)} font-normal border-0 whitespace-nowrap`} data-testid={`badge-my-task-status-${task.id}`}>
                          {task.status.replace('_', ' ')}
                        </Badge>
                        <Badge className={`${getPriorityColor(task.priority)} font-normal border-0 whitespace-nowrap`} data-testid={`badge-my-task-priority-${task.id}`}>
                          {task.priority}
                        </Badge>
                        <span className="text-xs text-muted-foreground ml-auto sm:ml-2 line-clamp-1">
                          Project #{task.projectId}
                        </span>
                      </div>
                      <h3 className="text-lg font-medium leading-tight">{task.title}</h3>
                      {task.description && (
                        <p className="text-sm text-muted-foreground line-clamp-1 mt-1">{task.description}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 sm:gap-4 shrink-0 min-w-[120px]">
                      {task.dueDate ? formatDueDate(task.dueDate) : <span className="text-sm text-muted-foreground">No due date</span>}
                      <Link href={`/projects/${task.projectId}`} className="text-primary hover:underline text-sm font-medium flex items-center gap-1">
                        View Project <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
