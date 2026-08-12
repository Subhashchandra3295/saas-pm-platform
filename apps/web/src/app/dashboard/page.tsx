"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { RequireAuth } from "@/components/RequireAuth";
import { api, ApiError } from "@/lib/api";
import type { Project } from "@/lib/types";

function DashboardContent() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function loadProjects() {
    const data = await api.listProjects();
    setProjects(data);
  }

  useEffect(() => {
    loadProjects().catch((err) =>
      setError(err instanceof ApiError ? err.message : "Failed to load projects"),
    );
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      await api.createProject({ name, description: description || undefined });
      setName("");
      setDescription("");
      await loadProjects();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create project");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold">Projects</h1>
        <p className="text-sm text-black/60 dark:text-white/60">
          Scoped to your organization only.
        </p>
      </div>

      <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Name
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-md border border-black/15 px-3 py-2 dark:border-white/20"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Description
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="rounded-md border border-black/15 px-3 py-2 dark:border-white/20"
          />
        </label>
        <button
          type="submit"
          disabled={creating}
          className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          {creating ? "Creating..." : "New project"}
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {projects === null ? (
        <p className="text-sm text-black/60 dark:text-white/60">Loading projects...</p>
      ) : projects.length === 0 ? (
        <p className="text-sm text-black/60 dark:text-white/60">No projects yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-black/10 dark:divide-white/10">
          {projects.map((project) => (
            <li key={project.id} className="py-3">
              <Link href={`/dashboard/projects/${project.id}`} className="font-medium hover:underline">
                {project.name}
              </Link>
              {project.description && (
                <p className="text-sm text-black/60 dark:text-white/60">{project.description}</p>
              )}
              <p className="text-xs text-black/40 dark:text-white/40">
                {project._count?.tasks ?? 0} task(s)
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <RequireAuth>
      <DashboardContent />
    </RequireAuth>
  );
}
