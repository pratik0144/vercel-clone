import { S3 } from "aws-sdk";
import fs from "fs";
import path from "path";


const s3 = new S3({
    accessKeyId: "localadmin",
    secretAccessKey: "localsecret123",
    endpoint: "http://localhost:8333",
    s3ForcePathStyle: true,
})

export async function downloadS3Folder(prefix: string) {
    console.log(prefix);
    const allFiles = await s3.listObjectsV2({
        Bucket: "deployments",
        Prefix: prefix,
    }).promise();

    const allPromises = allFiles.Contents?.map(({ Key }) => {
        return new Promise<void>((resolve, reject) => {
            if (!Key || Key.endsWith("/")) {
                resolve();
                return;
            }
            const finalOutputPath = path.join(__dirname, Key);
            const dirName = path.dirname(finalOutputPath);
            if (!fs.existsSync(dirName)) {
                fs.mkdirSync(dirName, { recursive: true });
            }
            const outputFile = fs.createWriteStream(finalOutputPath);
            s3.getObject({
                Bucket: "deployments",
                Key,
            })
                .createReadStream().on("error", reject).pipe(outputFile)
                .on("finish", resolve)
                .on("error", reject);
        });
    }) ?? [];

    await Promise.all(allPromises);
}

export async function copyFinalDist(id: string) {
    const folderPath = path.join(__dirname, `output/${id}/dist`);
    const allFiles = getAllFiles(folderPath);
    await Promise.all(
        allFiles.map(file =>
            uploadFile(`dist/${id}/` + file.slice(folderPath.length + 1), file)
        )
    );
}

const getAllFiles = (folderPath: string) => {
    let response: string[] = [];

    const allFilesAndFolders = fs.readdirSync(folderPath);allFilesAndFolders.forEach(file => {
        const fullFilePath = path.join(folderPath, file);
        if (fs.statSync(fullFilePath).isDirectory()) {
            response = response.concat(getAllFiles(fullFilePath))
        } else {
            response.push(fullFilePath);
        }
    });
    return response;
}

const uploadFile = async (fileName: string, localFilePath: string) => {
    const fileContent = fs.readFileSync(localFilePath);
    const response = await s3.upload({
        Body: fileContent,
        Bucket: "deployments",
        Key: fileName,
    }).promise();
    console.log(response);
}

