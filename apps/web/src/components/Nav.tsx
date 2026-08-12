"use client";

import Link from "next/link";
import { useAuth } from "@/context/AuthContext";

export function Nav() {
  const { user, logout } = useAuth();

  return (
    <header className="border-b border-black/10 dark:border-white/10">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <Link href={user ? "/dashboard" : "/"} className="font-semibold">
          SaaS PM Platform
        </Link>
        {user ? (
          <div className="flex items-center gap-4 text-sm">
            <span className="text-black/60 dark:text-white/60">
              {user.organizationName} &middot; {user.name}
            </span>
            <button
              onClick={logout}
              className="rounded-md border border-black/10 px-3 py-1.5 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
            >
              Log out
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 text-sm">
            <Link href="/login" className="hover:underline">
              Log in
            </Link>
            <Link
              href="/register"
              className="rounded-md bg-black px-3 py-1.5 text-white dark:bg-white dark:text-black"
            >
              Sign up
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
