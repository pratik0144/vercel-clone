// fileName => output/12312/src/App.jsx
// filePath => /User/pratikpotadar/vercel/dist/output/12312/src/App.jsx

import { S3 } from "aws-sdk";
import fs from "fs";

const s3 = new S3({
    accessKeyId: "localadmin",
    secretAccessKey: "localsecret123",
    endpoint: "http://localhost:8333",
    s3ForcePathStyle: true,
})


export const uploadFile=async(fileName: string, localFilePath: string) => {
    console.log("called");
    const fileContent = fs.readFileSync(localFilePath);
    const response = await s3.upload({
        Bucket:"deployments",
        Key:fileName,
        Body:fileContent,
    }).promise();

    console.log(response);

}