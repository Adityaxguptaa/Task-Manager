import { useState, useMemo } from "react";
import { useRoute } from "wouter";
import { AppLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { 
  useGetProject, getGetProjectQueryKey,
  useListProjectTasks, getListProjectTasksQueryKey,
  useCreateTask,
  useUpdateTask,
  useDeleteTask,
  useUpdateProject,
  useDeleteProject,
  useAddProjectMember,
  useRemoveProjectMember,
  useListUsers, getListUsersQueryKey,
  Task, TaskStatus, TaskPriority, ProjectRole
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, MoreVertical, Trash2, Calendar, Clock, Edit, Settings as SettingsIcon, UserPlus, UserMinus, X } from "lucide-react";
import { format, isPast, isToday, isTomorrow } from "date-fns";
import { useAuth } from "@/lib/auth";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

const createTaskSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  description: z.string().max(2000).optional(),
  status: z.enum(["todo", "in_progress", "done"]).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  assigneeId: z.number().nullable().optional(),
  dueDate: z.string().nullable().optional(),
});

export default function ProjectDetail() {
  const [, params] = useRoute("/projects/:projectId");
  const projectId = params?.projectId ? parseInt(params.projectId, 10) : 0;
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  
  const [filterStatus, setFilterStatus] = useState<TaskStatus | "all">("all");
  const [filterAssignedToMe, setFilterAssignedToMe] = useState(false);
  
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const { data: project, isLoading: isProjectLoading } = useGetProject(projectId, {
    query: { enabled: !!projectId, queryKey: getGetProjectQueryKey(projectId) }
  });

  const { data: tasks, isLoading: isTasksLoading } = useListProjectTasks(
    projectId,
    undefined,
    {
      query: {
        enabled: !!projectId,
        queryKey: getListProjectTasksQueryKey(projectId),
      },
    },
  );

  const { data: allUsers } = useListUsers({
    query: { queryKey: getListUsersQueryKey() }
  });

  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const addMember = useAddProjectMember();
  const removeMember = useRemoveProjectMember();
  const deleteProject = useDeleteProject();

  const isAdmin = project?.myRole === 'admin';

  // Task Form
  const taskForm = useForm<z.infer<typeof createTaskSchema>>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: "",
      description: "",
      status: "todo",
      priority: "medium",
      assigneeId: null,
      dueDate: null,
    },
  });

  // Edit Task Form
  const editTaskForm = useForm<z.infer<typeof createTaskSchema>>({
    resolver: zodResolver(createTaskSchema),
  });

  const openEditTask = (task: Task) => {
    setEditingTask(task);
    editTaskForm.reset({
      title: task.title,
      description: task.description || "",
      status: task.status,
      priority: task.priority,
      assigneeId: task.assigneeId,
      dueDate: task.dueDate ? task.dueDate.split('T')[0] : null,
    });
  };

  const handleCreateTask = async (values: z.infer<typeof createTaskSchema>) => {
    try {
      await createTask.mutateAsync({ 
        data: { 
          ...values, 
          projectId,
          dueDate: values.dueDate ? new Date(values.dueDate).toISOString() : undefined,
          assigneeId: values.assigneeId === 0 ? null : values.assigneeId
        } 
      });
      queryClient.invalidateQueries({ queryKey: getListProjectTasksQueryKey(projectId) });
      toast.success("Task created successfully");
      setIsCreateTaskOpen(false);
      taskForm.reset();
    } catch (error: any) {
      toast.error(error.message || "Failed to create task");
    }
  };

  const handleUpdateTask = async (values: z.infer<typeof createTaskSchema>) => {
    if (!editingTask) return;
    try {
      await updateTask.mutateAsync({ 
        taskId: editingTask.id,
        data: { 
          ...values,
          dueDate: values.dueDate ? new Date(values.dueDate).toISOString() : null,
          assigneeId: values.assigneeId === 0 ? null : values.assigneeId
        } 
      });
      queryClient.invalidateQueries({ queryKey: getListProjectTasksQueryKey(projectId) });
      toast.success("Task updated");
      setEditingTask(null);
    } catch (error: any) {
      toast.error(error.message || "Failed to update task");
    }
  };

  const handleQuickStatusChange = async (taskId: number, status: TaskStatus) => {
    try {
      // Optimistic update
      queryClient.setQueryData(getListProjectTasksQueryKey(projectId), (old: Task[] | undefined) => {
        if (!old) return old;
        return old.map(t => t.id === taskId ? { ...t, status } : t);
      });
      
      await updateTask.mutateAsync({ 
        taskId,
        data: { status } 
      });
      toast.success("Status updated");
    } catch (error: any) {
      // Revert on error
      queryClient.invalidateQueries({ queryKey: getListProjectTasksQueryKey(projectId) });
      toast.error(error.message || "Failed to update status");
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    if (!confirm("Are you sure you want to delete this task?")) return;
    try {
      await deleteTask.mutateAsync({ taskId });
      queryClient.invalidateQueries({ queryKey: getListProjectTasksQueryKey(projectId) });
      toast.success("Task deleted");
    } catch (error: any) {
      toast.error(error.message || "Failed to delete task");
    }
  };

  const handleAddMember = async (userId: number, role: ProjectRole) => {
    try {
      await addMember.mutateAsync({ projectId, data: { userId, role } });
      queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(projectId) });
      toast.success("Member added");
      setIsAddMemberOpen(false);
    } catch (error: any) {
      toast.error(error.message || "Failed to add member");
    }
  };

  const handleRemoveMember = async (userId: number) => {
    if (!confirm("Remove this member?")) return;
    try {
      await removeMember.mutateAsync({ projectId, userId });
      queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(projectId) });
      toast.success("Member removed");
    } catch (error: any) {
      toast.error(error.message || "Failed to remove member");
    }
  };

  // Filter tasks
  const filteredTasks = useMemo(() => {
    if (!tasks) return [];
    return tasks.filter(task => {
      if (filterStatus !== "all" && task.status !== filterStatus) return false;
      if (filterAssignedToMe && task.assigneeId !== currentUser?.id) return false;
      return true;
    });
  }, [tasks, filterStatus, filterAssignedToMe, currentUser?.id]);

  const tasksByStatus = useMemo(() => {
    const grouped = {
      todo: [] as Task[],
      in_progress: [] as Task[],
      done: [] as Task[]
    };
    filteredTasks.forEach(task => {
      if (grouped[task.status]) {
        grouped[task.status].push(task);
      }
    });
    return grouped;
  }, [filteredTasks]);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'low': return 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300';
      case 'medium': return 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300';
      case 'high': return 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300';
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
    
    return <span className={`flex items-center gap-1 text-xs ${colorClass}`}><Clock size={12} /> {format(date, 'MMM d')}</span>;
  };

  if (isProjectLoading || !projectId) {
    return (
      <AppLayout>
        <div className="flex justify-center items-center h-full">
          <Loader2 className="animate-spin text-primary w-8 h-8" />
        </div>
      </AppLayout>
    );
  }

  if (!project) {
    return (
      <AppLayout>
        <div className="text-center py-20">Project not found</div>
      </AppLayout>
    );
  }

  const membersNotAdded = allUsers?.filter(u => !project.members.some(m => m.userId === u.id)) || [];

  return (
    <AppLayout>
      <div className="flex flex-col h-full space-y-6">
        <div className="flex flex-col md:flex-row justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{project.name}</h1>
            <p className="text-muted-foreground mt-1 max-w-2xl">{project.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2 mr-4">
              {project.members.slice(0, 5).map(member => (
                <Avatar key={member.userId} className="h-8 w-8 border-2 border-background" title={`${member.name} (${member.role})`}>
                  <AvatarFallback className="bg-primary/10 text-xs text-primary">{member.name.charAt(0)}</AvatarFallback>
                </Avatar>
              ))}
              {project.members.length > 5 && (
                <div className="h-8 w-8 rounded-full border-2 border-background bg-muted flex items-center justify-center text-xs font-medium">
                  +{project.members.length - 5}
                </div>
              )}
            </div>
            {isAdmin && (
              <Dialog open={isAddMemberOpen} onOpenChange={setIsAddMemberOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" data-testid="button-add-member">
                    <UserPlus className="mr-2 h-4 w-4" />
                    Members
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Manage Members</DialogTitle>
                    <DialogDescription>Add or remove members from this project.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 my-4">
                    <h4 className="text-sm font-medium">Current Members</h4>
                    <div className="space-y-2 max-h-[200px] overflow-y-auto">
                      {project.members.map(member => (
                        <div key={member.userId} className="flex items-center justify-between bg-muted/50 p-2 rounded-md">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-6 w-6">
                              <AvatarFallback className="text-xs">{member.name.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <span className="text-sm">{member.name}</span>
                            <Badge variant="outline" className="text-[10px] h-4 px-1">{member.role}</Badge>
                          </div>
                          {member.userId !== currentUser?.id && (
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => handleRemoveMember(member.userId)} data-testid={`button-remove-member-${member.userId}`}>
                              <UserMinus size={14} />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>

                    <h4 className="text-sm font-medium pt-4 border-t">Add Member</h4>
                    <div className="space-y-2 max-h-[200px] overflow-y-auto">
                      {membersNotAdded.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No other users available to add.</p>
                      ) : (
                        membersNotAdded.map(u => (
                          <div key={u.id} className="flex items-center justify-between bg-muted/50 p-2 rounded-md">
                            <div className="flex items-center gap-2">
                              <Avatar className="h-6 w-6">
                                <AvatarFallback className="text-xs">{u.name.charAt(0)}</AvatarFallback>
                              </Avatar>
                              <span className="text-sm">{u.name}</span>
                            </div>
                            <Button variant="secondary" size="sm" className="h-6 text-xs" onClick={() => handleAddMember(u.id, "member")} data-testid={`button-add-user-${u.id}`}>
                              Add
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            )}

            <Dialog open={isCreateTaskOpen} onOpenChange={setIsCreateTaskOpen}>
              <DialogTrigger asChild>
                <Button data-testid="button-create-task">
                  <Plus className="mr-2 h-4 w-4" />
                  Task
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Task</DialogTitle>
                </DialogHeader>
                <Form {...taskForm}>
                  <form onSubmit={taskForm.handleSubmit(handleCreateTask)} className="space-y-4">
                    <FormField control={taskForm.control} name="title" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Title</FormLabel>
                        <FormControl><Input {...field} data-testid="input-task-title" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={taskForm.control} name="description" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl><Textarea className="resize-none" {...field} data-testid="input-task-desc" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={taskForm.control} name="status" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Status</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-task-status"><SelectValue placeholder="Select status" /></SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="todo">To Do</SelectItem>
                              <SelectItem value="in_progress">In Progress</SelectItem>
                              <SelectItem value="done">Done</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={taskForm.control} name="priority" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Priority</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-task-priority"><SelectValue placeholder="Select priority" /></SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="low">Low</SelectItem>
                              <SelectItem value="medium">Medium</SelectItem>
                              <SelectItem value="high">High</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={taskForm.control} name="assigneeId" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Assignee</FormLabel>
                          <Select onValueChange={(v) => field.onChange(v ? parseInt(v, 10) : null)} value={field.value?.toString() || ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-task-assignee"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="0">Unassigned</SelectItem>
                              {project.members.map(m => (
                                <SelectItem key={m.userId} value={m.userId.toString()}>{m.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={taskForm.control} name="dueDate" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Due Date</FormLabel>
                          <FormControl><Input type="date" {...field} value={field.value || ""} data-testid="input-task-due" /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setIsCreateTaskOpen(false)}>Cancel</Button>
                      <Button type="submit" disabled={createTask.isPending} data-testid="button-submit-task">Create</Button>
                    </DialogFooter>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 items-center bg-muted/30 p-2 rounded-lg border">
          <div className="flex items-center gap-2 mr-auto">
            <Label className="text-sm font-medium mr-2">Filters:</Label>
            <div className="flex items-center space-x-2">
              <Checkbox id="assignedToMe" checked={filterAssignedToMe} onCheckedChange={(c) => setFilterAssignedToMe(!!c)} data-testid="checkbox-filter-me" />
              <Label htmlFor="assignedToMe" className="text-sm font-normal cursor-pointer">Assigned to me</Label>
            </div>
          </div>
        </div>

        {/* Kanban Board */}
        <div className="flex-1 flex gap-4 overflow-x-auto pb-4">
          {(["todo", "in_progress", "done"] as const).map((status) => (
            <div key={status} className="flex-1 min-w-[300px] max-w-[400px] bg-muted/40 rounded-xl border flex flex-col h-[calc(100vh-280px)]">
              <div className="p-3 border-b flex justify-between items-center bg-muted/20">
                <h3 className="font-semibold capitalize flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${
                    status === 'todo' ? 'bg-slate-400' : 
                    status === 'in_progress' ? 'bg-blue-400' : 'bg-emerald-400'
                  }`} />
                  {status.replace('_', ' ')}
                  <span className="text-xs font-normal text-muted-foreground ml-1 bg-background px-2 py-0.5 rounded-full border">
                    {tasksByStatus[status].length}
                  </span>
                </h3>
              </div>
              <div className="p-3 flex-1 overflow-y-auto space-y-3">
                {isTasksLoading ? (
                  <div className="text-center py-4"><Loader2 className="animate-spin w-5 h-5 mx-auto text-muted-foreground" /></div>
                ) : tasksByStatus[status].length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground border-2 border-dashed rounded-lg bg-background/50">
                    No tasks
                  </div>
                ) : (
                  tasksByStatus[status].map(task => (
                    <Card key={task.id} className="cursor-grab hover:border-primary/50 shadow-sm transition-all" data-testid={`card-task-${task.id}`}>
                      <CardHeader className="p-3 pb-2 flex flex-row items-start justify-between space-y-0">
                        <div className="space-y-1 pr-4">
                          <Badge className={`${getPriorityColor(task.priority)} font-normal border-0 text-[10px] h-4 px-1.5`} data-testid={`badge-task-priority-${task.id}`}>
                            {task.priority}
                          </Badge>
                          <CardTitle className="text-sm font-medium leading-tight">{task.title}</CardTitle>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="-mr-2 -mt-2 h-8 w-8">
                              <MoreVertical size={14} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuLabel>Status</DropdownMenuLabel>
                            {status !== 'todo' && <DropdownMenuItem onClick={() => handleQuickStatusChange(task.id, 'todo')}>Move to To Do</DropdownMenuItem>}
                            {status !== 'in_progress' && <DropdownMenuItem onClick={() => handleQuickStatusChange(task.id, 'in_progress')}>Move to In Progress</DropdownMenuItem>}
                            {status !== 'done' && <DropdownMenuItem onClick={() => handleQuickStatusChange(task.id, 'done')}>Move to Done</DropdownMenuItem>}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => openEditTask(task)} data-testid={`menu-edit-${task.id}`}>
                              <Edit size={14} className="mr-2" /> Edit Task
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDeleteTask(task.id)} className="text-destructive focus:text-destructive" data-testid={`menu-delete-${task.id}`}>
                              <Trash2 size={14} className="mr-2" /> Delete Task
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </CardHeader>
                      <CardContent className="p-3 pt-0 pb-3">
                        {task.description && (
                          <p className="text-xs text-muted-foreground line-clamp-2 mt-1 mb-2">{task.description}</p>
                        )}
                        <div className="flex items-center justify-between mt-3">
                          <div className="flex items-center gap-2">
                            {task.assigneeId ? (
                              <Avatar className="h-6 w-6" title={task.assigneeName || 'Assigned'}>
                                <AvatarFallback className="bg-primary/10 text-[10px] text-primary border border-primary/20">
                                  {task.assigneeName?.charAt(0) || '?'}
                                </AvatarFallback>
                              </Avatar>
                            ) : (
                              <div className="h-6 w-6 rounded-full border border-dashed flex items-center justify-center bg-muted/50 text-[10px] text-muted-foreground" title="Unassigned">
                                ?
                              </div>
                            )}
                          </div>
                          {task.dueDate && formatDueDate(task.dueDate)}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Edit Task Dialog */}
        <Dialog open={!!editingTask} onOpenChange={(open) => !open && setEditingTask(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Task</DialogTitle>
            </DialogHeader>
            <Form {...editTaskForm}>
              <form onSubmit={editTaskForm.handleSubmit(handleUpdateTask)} className="space-y-4">
                <FormField control={editTaskForm.control} name="title" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl><Input {...field} data-testid="edit-input-task-title" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={editTaskForm.control} name="description" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl><Textarea className="resize-none" {...field} data-testid="edit-input-task-desc" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={editTaskForm.control} name="status" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="edit-select-task-status"><SelectValue placeholder="Select status" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="todo">To Do</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="done">Done</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={editTaskForm.control} name="priority" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Priority</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="edit-select-task-priority"><SelectValue placeholder="Select priority" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="low">Low</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={editTaskForm.control} name="assigneeId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assignee</FormLabel>
                      <Select onValueChange={(v) => field.onChange(v ? parseInt(v, 10) : null)} value={field.value?.toString() || ""}>
                        <FormControl>
                          <SelectTrigger data-testid="edit-select-task-assignee"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="0">Unassigned</SelectItem>
                          {project.members.map(m => (
                            <SelectItem key={m.userId} value={m.userId.toString()}>{m.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={editTaskForm.control} name="dueDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Due Date</FormLabel>
                      <FormControl><Input type="date" {...field} value={field.value || ""} data-testid="edit-input-task-due" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setEditingTask(null)}>Cancel</Button>
                  <Button type="submit" disabled={updateTask.isPending} data-testid="button-submit-edit-task">Update Task</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
