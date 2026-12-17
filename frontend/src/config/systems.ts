export const SYSTEMS_CONFIG = {
  uploadApiUrl:
    import.meta.env.VITE_UPLOAD_API_URL || "http://localhost:3000",
  requestHandlerProtocol:
    import.meta.env.VITE_REQUEST_HANDLER_PROTOCOL || "http",
  requestHandlerHost:
    import.meta.env.VITE_REQUEST_HANDLER_HOST || "localhost:3001",
  s3Endpoint: import.meta.env.VITE_S3_ENDPOINT || "http://localhost:8333",
  s3FilerUrl: import.meta.env.VITE_S3_FILER_URL || "http://localhost:8888",
  s3Bucket: import.meta.env.VITE_S3_BUCKET || "deployments",
  s3AdminUrl: import.meta.env.VITE_S3_ADMIN_URL || "http://localhost:23646",
  redisUiUrl: import.meta.env.VITE_REDIS_UI_URL || "http://localhost:5540",
  elasticmqUiUrl:
    import.meta.env.VITE_ELASTICMQ_UI_URL || "http://localhost:9325",
  dozzleUrl: import.meta.env.VITE_DOZZLE_URL || "http://localhost:9999",
  adminerUrl: import.meta.env.VITE_ADMINER_URL || "http://localhost:8081",
} as const;

export function getDeploymentUrl(id: string): string {
  const cleanId = id.trim();
  return `${SYSTEMS_CONFIG.requestHandlerProtocol}://${cleanId}.${SYSTEMS_CONFIG.requestHandlerHost}/`;
}

export function getDeploymentFilerUrl(
  folder: "output" | "dist",
  id: string
): string {
  const cleanId = id.trim();
  return `${SYSTEMS_CONFIG.s3FilerUrl}/buckets/${SYSTEMS_CONFIG.s3Bucket}/${folder}/${cleanId}/`;
}
