import { useGetDashboard, getGetDashboardQueryKey, useGetRecentActivity, getGetRecentActivityQueryKey } from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckSquare, ListTodo, AlertCircle, Clock, Activity, Loader2 } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { formatDistanceToNow, format } from "date-fns";
import { Badge } from "@/components/ui/badge";

export default function Dashboard() {
  const { data: dashboard, isLoading: isLoadingDashboard } = useGetDashboard({
    query: { queryKey: getGetDashboardQueryKey() }
  });

  const { data: activity, isLoading: isLoadingActivity } = useGetRecentActivity({
    query: { queryKey: getGetRecentActivityQueryKey() }
  });

  const isLoading = isLoadingDashboard || isLoadingActivity;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'todo': return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
      case 'in_progress': return 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300';
      case 'done': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'low': return 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300';
      case 'medium': return 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300';
      case 'high': return 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const pieData = dashboard ? [
    { name: 'To Do', value: dashboard.statusBreakdown.todo, color: 'hsl(var(--muted-foreground))' },
    { name: 'In Progress', value: dashboard.statusBreakdown.inProgress, color: 'hsl(var(--chart-3))' },
    { name: 'Done', value: dashboard.statusBreakdown.done, color: 'hsl(var(--chart-2))' },
  ].filter(d => d.value > 0) : [];

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground mt-2">Here's what's happening with your tasks.</p>
        </div>

        {isLoading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="animate-spin text-primary w-8 h-8" />
          </div>
        ) : !dashboard ? (
          <div>Failed to load dashboard data.</div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Tasks</CardTitle>
                  <ListTodo className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold" data-testid="stat-total">{dashboard.totalTasks}</div>
                  <p className="text-xs text-muted-foreground">Assigned to you</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Completed</CardTitle>
                  <CheckSquare className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400" data-testid="stat-completed">{dashboard.completedTasks}</div>
                  <p className="text-xs text-muted-foreground">Done tasks</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Overdue</CardTitle>
                  <AlertCircle className="h-4 w-4 text-red-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-red-600 dark:text-red-400" data-testid="stat-overdue">{dashboard.overdueTasks}</div>
                  <p className="text-xs text-muted-foreground">Needs attention</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Due Soon</CardTitle>
                  <Clock className="h-4 w-4 text-amber-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-amber-600 dark:text-amber-400" data-testid="stat-duesoon">{dashboard.dueSoonTasks}</div>
                  <p className="text-xs text-muted-foreground">Next 3 days</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
              <Card className="lg:col-span-3 flex flex-col">
                <CardHeader>
                  <CardTitle>Task Status</CardTitle>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col justify-center">
                  {pieData.length > 0 ? (
                    <div className="h-[250px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {pieData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: 'var(--shadow-md)' }} 
                          />
                          <Legend verticalAlign="bottom" height={36} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="text-center py-10 text-muted-foreground">No tasks to display</div>
                  )}
                  
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm border-t pt-4">
                    <div>
                      <div className="text-muted-foreground">Low</div>
                      <div className="font-semibold text-lg">{dashboard.priorityBreakdown.low}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Medium</div>
                      <div className="font-semibold text-lg">{dashboard.priorityBreakdown.medium}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">High</div>
                      <div className="font-semibold text-lg text-red-500">{dashboard.priorityBreakdown.high}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-4">
                <CardHeader>
                  <CardTitle>Upcoming Tasks</CardTitle>
                </CardHeader>
                <CardContent>
                  {dashboard.upcomingTasks.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No upcoming tasks. You're all caught up!
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {dashboard.upcomingTasks.map((task) => (
                        <div key={task.id} className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
                          <div className="space-y-1 truncate pr-4">
                            <p className="text-sm font-medium leading-none truncate">{task.title}</p>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Badge variant="secondary" className="font-normal border-0" data-testid={`badge-status-${task.id}`}>{task.status.replace('_', ' ')}</Badge>
                              {task.dueDate && (
                                <span className="flex items-center gap-1">
                                  <Clock size={12} />
                                  {format(new Date(task.dueDate), 'MMM d')}
                                </span>
                              )}
                            </div>
                          </div>
                          <Badge className={`${getPriorityColor(task.priority)} font-normal border-0 whitespace-nowrap`} data-testid={`badge-priority-${task.id}`}>
                            {task.priority}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity size={18} />
                  Recent Activity
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!activity || activity.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No recent activity.
                  </div>
                ) : (
                  <div className="space-y-6">
                    {activity.map((item) => (
                      <div key={item.id} className="flex gap-4">
                        <div className="relative mt-1 flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-20"></span>
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-primary"></span>
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm leading-none">
                            <span className="font-medium">{item.actorName}</span>
                            {' '}
                            {item.action === 'created' && 'created task'}
                            {item.action === 'completed' && 'completed task'}
                            {item.action === 'assigned' && 'was assigned to'}
                            {item.action === 'status_changed' && `changed status to ${item.status?.replace('_', ' ')} on`}
                            {' '}
                            <span className="font-medium">"{item.taskTitle}"</span>
                            {' in '}
                            <span className="font-medium">{item.projectName}</span>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppLayout>
  );
}
