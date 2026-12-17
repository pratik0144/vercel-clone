import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import axios from "axios";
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
import { DeploymentPipeline } from "@/components/DeploymentPipeline";
import { DeploymentsList } from "@/components/DeploymentsList";
import { SystemTopologyBar } from "@/components/SystemTopologyBar";
import {
  checkAllSystemsHealth,
  getDeploymentStatus,
  listStorageDeployments,
  triggerDeploy,
  type BackendDeploymentStatus,
  type DeploymentRecord,
  type SystemHealth,
} from "@/lib/vercel-api";
import { SYSTEMS_CONFIG } from "@/config/systems";
import { AlertCircle, Rocket, RotateCcw } from "lucide-react";

const INITIAL_SYSTEMS: SystemHealth[] = [
  {
    id: "upload",
    name: "Upload API (vercel)",
    endpointLabel: SYSTEMS_CONFIG.uploadApiUrl,
    status: "offline",
    detail: "Checking connection...",
  },
  {
    id: "deploy",
    name: "Deploy Worker",
    endpointLabel: "Redis build-queue",
    status: "offline",
    detail: "Checking worker status...",
  },
  {
    id: "request-handler",
    name: "Request Handler",
    endpointLabel: `*.${SYSTEMS_CONFIG.requestHandlerHost}`,
    status: "offline",
    detail: "Checking port 3001...",
  },
  {
    id: "local-aws",
    name: "Local AWS (SeaweedFS + Redis)",
    endpointLabel: SYSTEMS_CONFIG.s3Endpoint,
    status: "offline",
    detail: "Checking SeaweedFS...",
  },
];

function isValidRepoUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function Landing() {
  const [repoUrl, setRepoUrl] = useState("");
  const [activeId, setActiveId] = useState("");
  const [phase, setPhase] = useState<"idle" | "uploading" | "polling" | "deployed">("idle");
  const [backendStatus, setBackendStatus] = useState<BackendDeploymentStatus>(null);
  const [hasDistInStorage, setHasDistInStorage] = useState(false);
  const [deployError, setDeployError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [loadingDeployments, setLoadingDeployments] = useState(true);
  const [systems, setSystems] = useState<SystemHealth[]>(INITIAL_SYSTEMS);
  const [checkingHealth, setCheckingHealth] = useState(true);

  const pollTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setCheckingHealth(true);
    setLoadingDeployments(true);
    try {
      const records = await listStorageDeployments();
      setDeployments(records);
      const health = await checkAllSystemsHealth(records);
      setSystems(health);
    } finally {
      setCheckingHealth(false);
      setLoadingDeployments(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
    return () => {
      clearTimers();
    };
  }, [refreshAll, clearTimers]);

  const pollOnce = useCallback(
    async (id: string) => {
      try {
        const status = await getDeploymentStatus(id);
        setBackendStatus(status);
        setPollError(null);

        if (status === "deployed") {
          clearTimers();
          setHasDistInStorage(true);
          setPhase("deployed");
          void refreshAll();
        }
      } catch (err) {
        const msg = axios.isAxiosError(err)
          ? err.message
          : "Failed to poll deployment status";
        setPollError(`Status check paused: ${msg}`);
      }
    },
    [clearTimers, refreshAll]
  );

  const startPolling = useCallback(
    (id: string) => {
      clearTimers();
      setElapsedSeconds(0);

      elapsedTimerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);

      void pollOnce(id);
      pollTimerRef.current = window.setInterval(() => {
        void pollOnce(id);
      }, 2500);
    },
    [clearTimers, pollOnce]
  );

  async function handleDeploy(e: FormEvent) {
    e.preventDefault();
    setDeployError(null);
    setPollError(null);

    if (!isValidRepoUrl(repoUrl)) {
      setDeployError(
        "Enter a valid Git repository URL starting with https:// or http://"
      );
      return;
    }

    clearTimers();
    setActiveId("");
    setBackendStatus(null);
    setHasDistInStorage(false);
    setPhase("uploading");

    try {
      const { id } = await triggerDeploy(repoUrl);
      setActiveId(id);
      setBackendStatus("uploaded");
      setPhase("polling");
      void refreshAll();
      startPolling(id);
    } catch (err) {
      setPhase("idle");
      if (axios.isAxiosError(err)) {
        const detail =
          typeof err.response?.data?.error === "string"
            ? err.response.data.error
            : err.message;
        setDeployError(
          `Upload API (${SYSTEMS_CONFIG.uploadApiUrl}) failed: ${detail}`
        );
      } else {
        setDeployError("Unexpected error triggering deployment.");
      }
    }
  }

  function handleSelectDeployment(record: DeploymentRecord) {
    clearTimers();
    setDeployError(null);
    setPollError(null);
    setActiveId(record.id);
    setBackendStatus(record.redisStatus);
    setHasDistInStorage(record.hasDist);

    if (record.redisStatus === "deployed" || record.hasDist) {
      setPhase("deployed");
    } else {
      setPhase("polling");
      startPolling(record.id);
    }
  }

  async function handleLookupId(id: string) {
    const existing = deployments.find((d) => d.id === id);
    if (existing) {
      handleSelectDeployment(existing);
      return;
    }

    clearTimers();
    setDeployError(null);
    setPollError(null);
    setActiveId(id);
    setHasDistInStorage(false);

    try {
      const status = await getDeploymentStatus(id);
      setBackendStatus(status);
      if (status === "deployed") {
        setHasDistInStorage(true);
        setPhase("deployed");
      } else if (status === "uploaded") {
        setPhase("polling");
        startPolling(id);
      } else {
        setPhase("polling");
        setPollError(`No Redis status recorded yet for "${id}".`);
      }
    } catch {
      setPhase("polling");
      setPollError(`Could not reach ${SYSTEMS_CONFIG.uploadApiUrl}/status.`);
    }
  }

  function handleReset() {
    clearTimers();
    setRepoUrl("");
    setActiveId("");
    setPhase("idle");
    setBackendStatus(null);
    setHasDistInStorage(false);
    setDeployError(null);
    setPollError(null);
    setElapsedSeconds(0);
  }

  return (
    <main className="min-h-screen bg-gray-50 dark:bg-gray-900 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            Vercel Clone Control Plane
          </h1>
          <p className="text-sm text-muted-foreground">
            Connected to Upload API, Deploy Worker, Request Handler, and Local AWS Infra
          </p>
        </header>

        <SystemTopologyBar
          systems={systems}
          checking={checkingHealth}
          onRefresh={() => {
            void refreshAll();
          }}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="space-y-6 lg:col-span-6">
            <Card className="w-full">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-xl">
                      Deploy your GitHub Repository
                    </CardTitle>
                    <CardDescription>
                      Enter the URL of a Vite/React GitHub repository to build and serve locally
                    </CardDescription>
                  </div>
                  {(phase !== "idle" || repoUrl !== "") && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleReset}
                      title="Start a new deployment"
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      Reset
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleDeploy} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="github-url">GitHub Repository URL</Label>
                    <Input
                      id="github-url"
                      value={repoUrl}
                      onChange={(e) => {
                        setRepoUrl(e.target.value);
                        if (deployError) setDeployError(null);
                      }}
                      placeholder="https://github.com/username/repo"
                      disabled={phase === "uploading"}
                    />
                  </div>

                  {deployError && (
                    <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{deployError}</span>
                    </div>
                  )}

                  <Button
                    disabled={phase === "uploading" || phase === "polling" || !repoUrl.trim()}
                    className="w-full"
                    type="submit"
                  >
                    <Rocket className="mr-2 h-4 w-4" />
                    {phase === "uploading"
                      ? "Cloning & Uploading to S3..."
                      : phase === "polling"
                        ? `Building (${activeId})...`
                        : "Deploy Repository"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {phase !== "idle" && (
              <DeploymentPipeline
                deploymentId={activeId}
                phase={phase}
                backendStatus={backendStatus}
                hasDistInStorage={hasDistInStorage}
                elapsedSeconds={elapsedSeconds}
                pollError={pollError}
                onRetryPoll={
                  activeId ? () => startPolling(activeId) : undefined
                }
              />
            )}
          </div>

          <div className="lg:col-span-6">
            <DeploymentsList
              deployments={deployments}
              loading={loadingDeployments}
              selectedId={activeId}
              onSelectDeployment={handleSelectDeployment}
              onLookupId={(id) => {
                void handleLookupId(id);
              }}
              onRefresh={() => {
                void refreshAll();
              }}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
