import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listConnectorManifests } from "@/connectors/registry";
import { appConfig } from "@/config/app";
import { ProjectNav } from "@/components/projects/project-nav";
import {
  ConnectorsBoard,
  type ConnectorAccount,
  type ConnectorConnection,
} from "@/components/projects/connectors-board";

export const instant = false;

export default async function ConnectorsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  if (!appConfig.features.connectors) notFound();
  const { projectId } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id, name")
    .eq("id", projectId)
    .single();

  if (!project) notFound();

  // Bảo mật: KHÔNG select("*") trên provider_accounts — liệt kê tường minh
  // các cột an toàn, loại trừ encrypted_credentials hoàn toàn.
  const [{ data: accounts }, { data: connections }] = await Promise.all([
    supabase
      .from("provider_accounts")
      .select(
        "id, user_id, provider, account_label, scopes, status, last_error, created_at, updated_at"
      ),
    supabase
      .from("project_connections")
      .select(
        "id, provider, resource_id, resource_name, is_enabled, provider_account_id, provider_accounts(account_label, status)"
      )
      .eq("project_id", projectId),
  ]);

  return (
    <div>
      <h1 className="text-xl font-semibold">Connectors</h1>
      <ProjectNav projectId={projectId} />
      <ConnectorsBoard
        projectId={projectId}
        manifests={listConnectorManifests()}
        accounts={(accounts ?? []) as unknown as ConnectorAccount[]}
        connections={(connections ?? []) as unknown as ConnectorConnection[]}
      />
    </div>
  );
}
