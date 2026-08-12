import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-col items-center gap-6 py-16 text-center">
      <h1 className="text-4xl font-bold tracking-tight">
        Multi-tenant project management, built for teams.
      </h1>
      <p className="max-w-xl text-black/60 dark:text-white/60">
        Organizations, projects, and tasks with tenant-scoped auth, Redis-cached reads, and
        background job processing for notifications.
      </p>
      <div className="flex gap-3">
        <Link
          href="/register"
          className="rounded-md bg-black px-5 py-2.5 text-sm font-medium text-white dark:bg-white dark:text-black"
        >
          Create an organization
        </Link>
        <Link
          href="/login"
          className="rounded-md border border-black/10 px-5 py-2.5 text-sm font-medium hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          Log in
        </Link>
      </div>
    </div>
  );
}
