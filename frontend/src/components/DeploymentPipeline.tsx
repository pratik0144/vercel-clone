import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getDeploymentFilerUrl,
  getDeploymentUrl,
  listDistArtifacts,
  type ArtifactEntry,
  type BackendDeploymentStatus,
} from "@/lib/vercel-api";
import {
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Folder,
  Loader2,
  RefreshCw,
} from "lucide-react";

interface DeploymentPipelineProps {
  deploymentId: string;
  phase: "uploading" | "polling" | "deployed";
  backendStatus: BackendDeploymentStatus;
  hasDistInStorage: boolean;
  elapsedSeconds: number;
  pollError: string | null;
  onRetryPoll?: () => void;
}

type StepState = "done" | "active" | "pending";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DeploymentPipeline({
  deploymentId,
  phase,
  backendStatus,
  hasDistInStorage,
  elapsedSeconds,
  pollError,
  onRetryPoll,
}: DeploymentPipelineProps) {
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showArtifacts, setShowArtifacts] = useState(false);
  const [artifacts, setArtifacts] = useState<ArtifactEntry[]>([]);
  const [loadingArtifacts, setLoadingArtifacts] = useState(false);

  const isReady =
    phase === "deployed" || backendStatus === "deployed" || hasDistInStorage;
  const liveUrl = deploymentId ? getDeploymentUrl(deploymentId) : "";

  useEffect(() => {
    setShowPreview(false);
    setShowArtifacts(false);
    setArtifacts([]);
  }, [deploymentId]);

  useEffect(() => {
    if (!showArtifacts || !deploymentId || !isReady) return;
    let cancelled = false;
    setLoadingArtifacts(true);
    listDistArtifacts(deploymentId)
      .then((items) => {
        if (!cancelled) setArtifacts(items);
      })
      .finally(() => {
        if (!cancelled) setLoadingArtifacts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showArtifacts, deploymentId, isReady]);

  const steps: { title: string; subtitle: string; state: StepState }[] = [
    {
      title: "1. Upload API (vercel :3000)",
      subtitle:
        phase === "uploading"
          ? "Cloning GitHub repository & uploading files..."
          : `Source cloned & uploaded to output/${deploymentId}`,
      state: phase === "uploading" ? "active" : "done",
    },
    {
      title: "2. Local Cloud (SeaweedFS + Redis)",
      subtitle:
        phase === "uploading"
          ? "Waiting to store source files and push build-queue job"
          : `Stored in S3 bucket & queued in Redis (status: ${backendStatus ?? (isReady ? "deployed" : "uploaded")})`,
      state: phase === "uploading" ? "pending" : "done",
    },
    {
      title: "3. Deploy Service (vercel-deploy-service)",
      subtitle: isReady
        ? `Built project & uploaded dist/${deploymentId} to SeaweedFS`
        : phase === "polling"
          ? `Running npm install && npm run build (${elapsedSeconds}s elapsed)...`
          : "Queued for build worker",
      state: isReady ? "done" : phase === "polling" ? "active" : "pending",
    },
    {
      title: "4. Request Handler (vercel-request-handler :3001)",
      subtitle: isReady
        ? `Serving live at ${liveUrl}`
        : "Waiting for dist artifacts before serving",
      state: isReady ? "done" : "pending",
    },
  ];

  async function handleCopy() {
    if (!liveUrl) return;
    await navigator.clipboard.writeText(liveUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-lg">
              {isReady ? "Deployment Live" : "Deployment Pipeline"}
            </CardTitle>
            <CardDescription>
              {deploymentId ? (
                <>
                  Deployment ID:{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                    {deploymentId}
                  </code>
                </>
              ) : (
                "Initializing upload to vercel service..."
              )}
            </CardDescription>
          </div>
          {isReady ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {phase === "uploading" ? "Uploading" : "Building"}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <ol className="space-y-3">
          {steps.map((step) => (
            <li key={step.title} className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {step.state === "done" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : step.state === "active" ? (
                  <Loader2 className="h-4 w-4 animate-spin text-amber-600 dark:text-amber-400" />
                ) : (
                  <div className="h-4 w-4 rounded-full border-2 border-muted-foreground/30" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium leading-tight">{step.title}</p>
                <p className="text-xs text-muted-foreground break-all">
                  {step.subtitle}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {pollError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span>{pollError}</span>
            {onRetryPoll && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetryPoll}
              >
                <RefreshCw className="mr-1.5 h-3 w-3" />
                Retry Check
              </Button>
            )}
          </div>
        )}

        {isReady && deploymentId && (
          <div className="space-y-4 border-t pt-4">
            <div className="space-y-2">
              <Label htmlFor="deployed-url">
                Deployed URL (via vercel-request-handler)
              </Label>
              <div className="flex gap-2">
                <Input
                  id="deployed-url"
                  readOnly
                  type="url"
                  value={liveUrl}
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleCopy}
                  title="Copy URL"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild className="flex-1 min-w-[140px]">
                <a href={liveUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-1.5 h-4 w-4" />
                  Visit Website
                </a>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowPreview((prev) => !prev)}
              >
                {showPreview ? (
                  <>
                    <EyeOff className="mr-1.5 h-4 w-4" />
                    Hide Preview
                  </>
                ) : (
                  <>
                    <Eye className="mr-1.5 h-4 w-4" />
                    Live Preview
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowArtifacts((prev) => !prev)}
              >
                <Folder className="mr-1.5 h-4 w-4" />
                {showArtifacts ? "Hide S3 Files" : "Inspect S3 Files"}
              </Button>
            </div>

            {showPreview && (
              <div className="overflow-hidden rounded-lg border bg-background">
                <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
                  <span className="truncate font-mono">{liveUrl}</span>
                  <a
                    href={liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
                  >
                    Open Tab
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <iframe
                  title={`Preview ${deploymentId}`}
                  src={liveUrl}
                  className="h-96 w-full bg-white"
                />
              </div>
            )}

            {showArtifacts && (
              <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    SeaweedFS Built Artifacts (dist/{deploymentId}/)
                  </span>
                  <div className="flex gap-3">
                    <a
                      href={getDeploymentFilerUrl("output", deploymentId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground underline"
                    >
                      Source (output/)
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={getDeploymentFilerUrl("dist", deploymentId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground underline"
                    >
                      Dist (dist/)
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
                {loadingArtifacts ? (
                  <p className="text-muted-foreground">Loading S3 files...</p>
                ) : artifacts.length === 0 ? (
                  <p className="text-muted-foreground">
                    No files listed in SeaweedFS Filer.
                  </p>
                ) : (
                  <ul className="max-h-44 overflow-y-auto space-y-1 font-mono">
                    {artifacts.map((item) => (
                      <li
                        key={item.fullPath}
                        className="flex items-center justify-between gap-2 rounded px-1.5 py-0.5 hover:bg-muted"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          {item.isDirectory ? (
                            <Folder className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                          ) : (
                            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          )}
                          <span className="truncate">{item.name}</span>
                        </span>
                        {!item.isDirectory && (
                          <span className="shrink-0 text-muted-foreground">
                            {formatBytes(item.size)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
