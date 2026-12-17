import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { DeploymentRecord } from "@/lib/vercel-api";
import { ExternalLink, RefreshCw, Search } from "lucide-react";

interface DeploymentsListProps {
  deployments: DeploymentRecord[];
  loading: boolean;
  selectedId: string;
  onSelectDeployment: (record: DeploymentRecord) => void;
  onLookupId: (id: string) => void;
  onRefresh: () => void;
}

function getStatusBadge(record: DeploymentRecord): {
  label: string;
  className: string;
} {
  if (record.redisStatus === "deployed") {
    return {
      label: "Deployed",
      className:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    };
  }
  if (record.hasDist) {
    return {
      label: "Built in S3",
      className:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    };
  }
  if (record.redisStatus === "uploaded") {
    return {
      label: "Queued / Building",
      className:
        "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    };
  }
  return {
    label: "Source Only",
    className: "border-border bg-muted text-muted-foreground",
  };
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

export function DeploymentsList({
  deployments,
  loading,
  selectedId,
  onSelectDeployment,
  onLookupId,
  onRefresh,
}: DeploymentsListProps) {
  const [lookupInput, setLookupInput] = useState("");

  function handleLookupSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = lookupInput.trim();
    if (!cleaned) return;
    onLookupId(cleaned);
    setLookupInput("");
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-lg">Deployments</CardTitle>
            <CardDescription>
              Synced from SeaweedFS S3 &amp; Redis status via Upload API
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onRefresh}
            disabled={loading}
            title="Reload deployments"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <form onSubmit={handleLookupSubmit} className="flex gap-2">
          <Input
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Inspect deployment ID (e.g. tbxvnn8xfa)"
            className="font-mono text-xs"
          />
          <Button type="submit" variant="secondary" size="sm">
            <Search className="mr-1.5 h-3.5 w-3.5" />
            Check
          </Button>
        </form>

        {loading && deployments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Loading deployments from SeaweedFS...
          </p>
        ) : deployments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No deployments found in SeaweedFS bucket yet.
          </p>
        ) : (
          <div className="divide-y rounded-md border">
            {deployments.map((record) => {
              const badge = getStatusBadge(record);
              const isSelected = record.id === selectedId;
              const isServable =
                record.hasDist || record.redisStatus === "deployed";

              return (
                <div
                  key={record.id}
                  className={`flex flex-wrap items-center justify-between gap-3 p-3 transition-colors ${
                    isSelected ? "bg-muted/60" : "hover:bg-muted/30"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectDeployment(record)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold">
                        {record.id}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatTimestamp(record.updatedAt)}
                    </p>
                  </button>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant={isSelected ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => onSelectDeployment(record)}
                    >
                      Inspect
                    </Button>
                    {isServable && (
                      <Button asChild variant="outline" size="sm">
                        <a
                          href={record.liveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open
                          <ExternalLink className="ml-1.5 h-3 w-3" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
