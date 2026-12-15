import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { EmailAuthForm } from "@/components/auth/email-auth-form";

function safeNext(raw?: string): string | undefined {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return undefined;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const errorMsg: Record<string, string> = {
    auth_callback_failed: "Đăng nhập thất bại — thử lại hoặc dùng email.",
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-8 text-center">
        <h1 className="text-xl font-semibold">Đăng nhập</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Google hoặc email công việc đều được.
        </p>
        {params.error && (
          <p className="mt-3 rounded border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
            {errorMsg[params.error] ?? "Đăng nhập thất bại — thử lại."}
          </p>
        )}
        <div className="mt-6">
          <GoogleSignInButton next={next} />
        </div>
        <div className="my-4 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          hoặc
          <span className="h-px flex-1 bg-border" />
        </div>
        <EmailAuthForm next={next} />
      </div>
    </main>
  );
}
