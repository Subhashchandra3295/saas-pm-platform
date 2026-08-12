"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import { RequireAuth } from "@/components/RequireAuth";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import type { Project, Task, TaskStatus } from "@/lib/types";

const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  TODO: "IN_PROGRESS",
  IN_PROGRESS: "DONE",
  DONE: "TODO",
};

function ProjectDetail({ projectId }: { projectId: string }) {
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function load() {
    const data = await api.getProject(projectId);
    setProject(data);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load project"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      await api.createTask(projectId, { title });
      setTitle("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create task");
    } finally {
      setCreating(false);
    }
  }

  async function handleAssignToMe(task: Task) {
    if (!user) return;
    try {
      await api.updateTask(projectId, task.id, { assigneeId: user.id });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to assign task");
    }
  }

  async function handleAdvanceStatus(task: Task) {
    try {
      await api.updateTask(projectId, task.id, { status: NEXT_STATUS[task.status] });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update task");
    }
  }

  async function handleDeleteTask(task: Task) {
    try {
      await api.deleteTask(projectId, task.id);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete task");
    }
  }

  if (!project) {
    return <p className="text-sm text-black/60 dark:text-white/60">Loading project...</p>;
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold">{project.name}</h1>
        {project.description && (
          <p className="text-sm text-black/60 dark:text-white/60">{project.description}</p>
        )}
      </div>

      <form onSubmit={handleCreateTask} className="flex items-end gap-3">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          New task
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-md border border-black/15 px-3 py-2 dark:border-white/20"
          />
        </label>
        <button
          type="submit"
          disabled={creating}
          className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          {creating ? "Adding..." : "Add task"}
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <ul className="flex flex-col divide-y divide-black/10 dark:divide-white/10">
        {project.tasks?.length ? (
          project.tasks.map((task) => (
            <li key={task.id} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-medium">{task.title}</p>
                <p className="text-xs text-black/40 dark:text-white/40">
                  {task.assigneeId ? "Assigned" : "Unassigned"}
                </p>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <button
                  onClick={() => handleAdvanceStatus(task)}
                  className="rounded-md border border-black/10 px-2.5 py-1 dark:border-white/15"
                >
                  {STATUS_LABEL[task.status]}
                </button>
                {!task.assigneeId && (
                  <button
                    onClick={() => handleAssignToMe(task)}
                    className="rounded-md border border-black/10 px-2.5 py-1 dark:border-white/15"
                  >
                    Assign to me
                  </button>
                )}
                <button
                  onClick={() => handleDeleteTask(task)}
                  className="text-red-600 hover:underline"
                >
                  Delete
                </button>
              </div>
            </li>
          ))
        ) : (
          <p className="text-sm text-black/60 dark:text-white/60">No tasks yet.</p>
        )}
      </ul>
    </div>
  );
}

export default function ProjectPage({ params }: PageProps<"/dashboard/projects/[id]">) {
  const { id } = use(params);
  return (
    <RequireAuth>
      <ProjectDetail projectId={id} />
    </RequireAuth>
  );
}
