import axios from "axios";
import {
  SYSTEMS_CONFIG,
  getDeploymentFilerUrl,
  getDeploymentUrl,
} from "@/config/systems";

export type BackendDeploymentStatus = "uploaded" | "deployed" | string | null;

export interface SystemHealth {
  id: "upload" | "deploy" | "request-handler" | "local-aws";
  name: string;
  endpointLabel: string;
  status: "online" | "offline" | "active" | "standby";
  detail: string;
}

export interface StorageEntry {
  FullPath: string;
  Mtime: string;
  FileSize: number;
  Mime: string;
  Mode: number;
}

export interface DeploymentRecord {
  id: string;
  hasOutput: boolean;
  hasDist: boolean;
  redisStatus: BackendDeploymentStatus;
  updatedAt: string;
  liveUrl: string;
}

export interface ArtifactEntry {
  name: string;
  fullPath: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: string;
}

interface FilerListResponse {
  Path?: string;
  Entries?: StorageEntry[] | null;
}

const uploadClient = axios.create({
  baseURL: SYSTEMS_CONFIG.uploadApiUrl,
});

function isDirectoryMode(mode: number): boolean {
  // SeaweedFS returns POSIX file mode where S_IFDIR (0040000 = 16384) or Go os.ModeDir (1 << 31) marks directories
  return (mode & 0x80000000) !== 0 || (mode & 0o040000) !== 0 || mode === 2147484153;
}

export async function triggerDeploy(repoUrl: string): Promise<{ id: string }> {
  const res = await uploadClient.post<{ id: string }>("/deploy", {
    repoUrl: repoUrl.trim(),
  });
  return res.data;
}

export async function getDeploymentStatus(
  id: string
): Promise<BackendDeploymentStatus> {
  const res = await uploadClient.get<{ status: BackendDeploymentStatus }>(
    "/status",
    {
      params: { id: id.trim() },
      timeout: 5000,
    }
  );
  return res.data.status ?? null;
}

async function fetchFilerEntries(
  path: string
): Promise<StorageEntry[]> {
  try {
    const res = await fetch(
      `${SYSTEMS_CONFIG.s3FilerUrl}${path}`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as FilerListResponse;
    return data.Entries ?? [];
  } catch {
    return [];
  }
}

export async function listStorageDeployments(): Promise<DeploymentRecord[]> {
  const bucketBase = `/buckets/${SYSTEMS_CONFIG.s3Bucket}`;
  const [outputEntries, distEntries] = await Promise.all([
    fetchFilerEntries(`${bucketBase}/output/`),
    fetchFilerEntries(`${bucketBase}/dist/`),
  ]);

  const map = new Map<
    string,
    { hasOutput: boolean; hasDist: boolean; updatedAt: string }
  >();

  for (const entry of outputEntries) {
    const id = entry.FullPath.split("/").filter(Boolean).pop();
    if (!id) continue;
    map.set(id, {
      hasOutput: true,
      hasDist: false,
      updatedAt: entry.Mtime,
    });
  }

  for (const entry of distEntries) {
    const id = entry.FullPath.split("/").filter(Boolean).pop();
    if (!id) continue;
    const existing = map.get(id);
    const newerTime =
      existing && existing.updatedAt > entry.Mtime
        ? existing.updatedAt
        : entry.Mtime;
    map.set(id, {
      hasOutput: existing?.hasOutput ?? false,
      hasDist: true,
      updatedAt: newerTime,
    });
  }

  const records = Array.from(map.entries())
    .sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt))
    .slice(0, 20);

  const enriched = await Promise.all(
    records.map(async ([id, meta]) => {
      let redisStatus: BackendDeploymentStatus = null;
      try {
        redisStatus = await getDeploymentStatus(id);
      } catch {
        redisStatus = null;
      }

      return {
        id,
        hasOutput: meta.hasOutput,
        hasDist: meta.hasDist,
        redisStatus,
        updatedAt: meta.updatedAt,
        liveUrl: getDeploymentUrl(id),
      } satisfies DeploymentRecord;
    })
  );

  return enriched;
}

export async function listDistArtifacts(id: string): Promise<ArtifactEntry[]> {
  const cleanId = id.trim();
  const rootPath = `/buckets/${SYSTEMS_CONFIG.s3Bucket}/dist/${cleanId}/`;
  const entries = await fetchFilerEntries(rootPath);

  const results: ArtifactEntry[] = [];
  for (const entry of entries) {
    const name = entry.FullPath.split("/").filter(Boolean).pop() ?? entry.FullPath;
    const isDir = isDirectoryMode(entry.Mode);
    results.push({
      name: isDir ? `${name}/` : name,
      fullPath: entry.FullPath,
      isDirectory: isDir,
      size: entry.FileSize,
      modifiedAt: entry.Mtime,
    });

    if (isDir) {
      const nested = await fetchFilerEntries(`${entry.FullPath}/`);
      for (const child of nested) {
        const childName =
          child.FullPath.split("/").filter(Boolean).pop() ?? child.FullPath;
        const childIsDir = isDirectoryMode(child.Mode);
        results.push({
          name: `${name}/${childName}${childIsDir ? "/" : ""}`,
          fullPath: child.FullPath,
          isDirectory: childIsDir,
          size: child.FileSize,
          modifiedAt: child.Mtime,
        });
      }
    }
  }

  return results;
}

export async function checkAllSystemsHealth(
  deployments?: DeploymentRecord[]
): Promise<SystemHealth[]> {
  // 1. Upload Service (vercel :3000) + Redis connectivity check via /status
  const uploadPromise = (async (): Promise<SystemHealth> => {
    try {
      await getDeploymentStatus("__healthcheck__");
      return {
        id: "upload",
        name: "Upload API (vercel)",
        endpointLabel: SYSTEMS_CONFIG.uploadApiUrl,
        status: "online",
        detail: "Express :3000 & Redis connected",
      };
    } catch {
      return {
        id: "upload",
        name: "Upload API (vercel)",
        endpointLabel: SYSTEMS_CONFIG.uploadApiUrl,
        status: "offline",
        detail: "Cannot reach :3000/status",
      };
    }
  })();

  // 2. Local Cloud Infra (local-aws-setup SeaweedFS S3 :8333)
  const localAwsPromise = (async (): Promise<SystemHealth> => {
    try {
      const res = await fetch(`${SYSTEMS_CONFIG.s3Endpoint}/healthz`, {
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        return {
          id: "local-aws",
          name: "Local AWS (SeaweedFS + Redis)",
          endpointLabel: SYSTEMS_CONFIG.s3Endpoint,
          status: "online",
          detail: `Bucket "${SYSTEMS_CONFIG.s3Bucket}" healthy`,
        };
      }
      return {
        id: "local-aws",
        name: "Local AWS (SeaweedFS + Redis)",
        endpointLabel: SYSTEMS_CONFIG.s3Endpoint,
        status: "offline",
        detail: `SeaweedFS returned HTTP ${res.status}`,
      };
    } catch {
      return {
        id: "local-aws",
        name: "Local AWS (SeaweedFS + Redis)",
        endpointLabel: SYSTEMS_CONFIG.s3Endpoint,
        status: "offline",
        detail: "SeaweedFS :8333 unreachable",
      };
    }
  })();

  // 3. Request Handler (vercel-request-handler :3001)
  const probeId = deployments?.find((d) => d.hasDist)?.id;
  const requestHandlerTarget = probeId
    ? getDeploymentUrl(probeId)
    : `${SYSTEMS_CONFIG.requestHandlerProtocol}://${SYSTEMS_CONFIG.requestHandlerHost}/`;

  const requestHandlerPromise = (async (): Promise<SystemHealth> => {
    try {
      await fetch(requestHandlerTarget, {
        mode: "no-cors",
        signal: AbortSignal.timeout(3000),
      });
      return {
        id: "request-handler",
        name: "Request Handler",
        endpointLabel: `*.${SYSTEMS_CONFIG.requestHandlerHost}`,
        status: "online",
        detail: probeId
          ? `Serving ${probeId}.${SYSTEMS_CONFIG.requestHandlerHost}`
          : "Listening on :3001",
      };
    } catch {
      return {
        id: "request-handler",
        name: "Request Handler",
        endpointLabel: `*.${SYSTEMS_CONFIG.requestHandlerHost}`,
        status: "offline",
        detail: "Port 3001 unreachable",
      };
    }
  })();

  const [uploadHealth, localAwsHealth, requestHandlerHealth] = await Promise.all([
    uploadPromise,
    localAwsPromise,
    requestHandlerPromise,
  ]);

  // 4. Deploy Worker (vercel-deploy-service) inferred from queue activity & built outputs
  const activeBuilds =
    deployments?.filter((d) => d.redisStatus === "uploaded" && !d.hasDist)
      .length ?? 0;
  const builtCount = deployments?.filter((d) => d.hasDist).length ?? 0;

  const deployWorkerHealth: SystemHealth =
    uploadHealth.status === "online" && localAwsHealth.status === "online"
      ? {
          id: "deploy",
          name: "Deploy Worker",
          endpointLabel: "Redis build-queue",
          status: activeBuilds > 0 ? "active" : "standby",
          detail:
            activeBuilds > 0
              ? `${activeBuilds} build${activeBuilds > 1 ? "s" : ""} in progress`
              : `${builtCount} dist artifact${builtCount === 1 ? "" : "s"} built`,
        }
      : {
          id: "deploy",
          name: "Deploy Worker",
          endpointLabel: "Redis build-queue",
          status: "offline",
          detail: "Waiting for Redis & S3",
        };

  return [
    uploadHealth,
    deployWorkerHealth,
    requestHandlerHealth,
    localAwsHealth,
  ];
}

export { getDeploymentFilerUrl, getDeploymentUrl };
