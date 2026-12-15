"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { acceptInvitationAction } from "@/app/actions/members";

/** Nút chấp nhận lời mời — xong chuyển vào overview của project. */
export function AcceptInvitationButton({ token }: { token: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div>
      <Button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await acceptInvitationAction(token);
            if (res.error) {
              setMsg(`❌ ${res.error}`);
            } else {
              router.push(`/projects/${res.data?.projectId as string}/overview`);
              router.refresh();
            }
          })
        }
      >
        {pending ? "Đang xử lý…" : "Chấp nhận lời mời"}
      </Button>
      {msg && <p className="mt-2 text-xs text-destructive">{msg}</p>}
    </div>
  );
}
