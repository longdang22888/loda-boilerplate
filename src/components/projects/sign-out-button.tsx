"use client";

import { Button } from "@/components/ui/button";
import { signOut } from "@/app/actions/projects";
import { useTransition } from "react";

export function SignOutButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => startTransition(async () => signOut())}
    >
      {pending ? "..." : "Đăng xuất"}
    </Button>
  );
}
