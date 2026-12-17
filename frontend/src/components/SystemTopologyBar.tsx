import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SYSTEMS_CONFIG } from "@/config/systems";
import type { SystemHealth } from "@/lib/vercel-api";
import {
  Cloud,
  Cpu,
  ExternalLink,
  Globe,
  RefreshCw,
  UploadCloud,
} from "lucide-react";

interface SystemTopologyBarProps {
  systems: SystemHealth[];
  checking: boolean;
  onRefresh: () => void;
}

const SYSTEM_ICONS = {
  upload: UploadCloud,
  deploy: Cpu,
  "request-handler": Globe,
  "local-aws": Cloud,
} as const;

const STATUS_BADGE = {
  online: {
    label: "Online",
    dot: "bg-emerald-500",
    pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  },
  active: {
    label: "Building",
    dot: "bg-amber-500 animate-pulse",
    pill: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  },
  standby: {
    label: "Ready",
    dot: "bg-emerald-500",
    pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  },
  offline: {
    label: "Offline",
    dot: "bg-rose-500",
    pill: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  },
} as const;

const INFRA_LINKS = [
  { label: "SeaweedFS Admin", url: SYSTEMS_CONFIG.s3AdminUrl },
  { label: "S3 Filer", url: `${SYSTEMS_CONFIG.s3FilerUrl}/buckets/${SYSTEMS_CONFIG.s3Bucket}/` },
  { label: "RedisInsight", url: SYSTEMS_CONFIG.redisUiUrl },
  { label: "ElasticMQ", url: SYSTEMS_CONFIG.elasticmqUiUrl },
  { label: "Dozzle Logs", url: SYSTEMS_CONFIG.dozzleUrl },
  { label: "Adminer DB", url: SYSTEMS_CONFIG.adminerUrl },
];

export function SystemTopologyBar({
  systems,
  checking,
  onRefresh,
}: SystemTopologyBarProps) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Connected Vercel Systems (4/4)
          </h2>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={checking}
        >
          <RefreshCw
            className={`mr-1.5 h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`}
          />
          {checking ? "Checking..." : "Refresh Status"}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {systems.map((sys) => {
          const Icon = SYSTEM_ICONS[sys.id];
          const badge = STATUS_BADGE[sys.status];
          return (
            <Card key={sys.id} className="bg-card/80">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="rounded-md border bg-muted/50 p-1.5">
                      <Icon className="h-4 w-4 text-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold leading-tight">
                        {sys.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {sys.endpointLabel}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.pill}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                    {badge.label}
                  </span>
                </div>
                <p className="mt-2.5 truncate text-xs text-muted-foreground">
                  {sys.detail}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground/80">Local Cloud UIs:</span>
        {INFRA_LINKS.map((link) => (
          <a
            key={link.label}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
          >
            {link.label}
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
        ))}
      </div>
    </section>
  );
}
