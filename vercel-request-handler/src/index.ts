import express from "express";
import { S3 } from "aws-sdk";

const s3 = new S3({
    accessKeyId: "localadmin",
    secretAccessKey: "localsecret123",
    endpoint: "http://localhost:8333",
    s3ForcePathStyle: true,
})

const app = express();

function getContentType(filePath: string): string {
    if (filePath.endsWith(".html")) return "text/html";
    if (filePath.endsWith(".css")) return "text/css";
    if (filePath.endsWith(".svg")) return "image/svg+xml";
    if (filePath.endsWith(".png")) return "image/png";
    if (filePath.endsWith(".json")) return "application/json";
    return "application/javascript";
}

app.get("/{*splat}", async (req, res) => {
    const host = req.hostname;
    const id = host.split(".")[0];
    const filePath = req.path === "/" ? "/index.html" : req.path;

    try {
        const contents = await s3.getObject({
            Bucket: "deployments",
            Key: `dist/${id}${filePath}`
        }).promise();

        res.set("Content-Type", getContentType(filePath));
        res.send(contents.Body);
    } catch {
        res.status(404).send("Not found");
    }
});

app.listen(3001);