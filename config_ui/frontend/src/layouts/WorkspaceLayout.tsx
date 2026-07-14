import { SessionFilesUiProvider } from "@/context/SessionFilesUiContext";
import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";
import { JsonPreviewPanel } from "@/features/preview/JsonPreviewPanel";
import { SessionFilesStrip } from "@/features/upload/SessionFilesStrip";
import { BlueprintSidebar } from "@/layouts/BlueprintSidebar";
import { BlueprintViewport } from "@/layouts/BlueprintViewport";
import { GlobalHeader } from "@/layouts/GlobalHeader";

function WorkspaceShell() {
  const { activeBlueprint, sessionStatus } = useWorkspace();

  if (sessionStatus === "loading") {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-2 bg-background text-foreground">
        <p className="text-sm font-medium">Restoring session…</p>
        <p className="text-xs text-[var(--color-text-subtle)]">
          Loading workspace from the Config UI API
        </p>
      </div>
    );
  }

  return (
    <SessionFilesUiProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
        <GlobalHeader />
        <SessionFilesStrip />
        <div className="flex min-h-0 flex-1">
          <BlueprintSidebar />
          <BlueprintViewport activeBlueprint={activeBlueprint} />
        </div>
        <JsonPreviewPanel />
      </div>
    </SessionFilesUiProvider>
  );
}

export function WorkspaceLayout() {
  return (
    <WorkspaceProvider>
      <WorkspaceShell />
    </WorkspaceProvider>
  );
}
