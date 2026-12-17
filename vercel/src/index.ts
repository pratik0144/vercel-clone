import express from "express";
import cors from "cors";
import { simpleGit } from 'simple-git';
import {generate} from "./utils";
import path from 'path';
import { getAllFiles } from "./file";
import { uploadFile } from "./aws";
import { createClient } from "redis";
const publisher = createClient();    // this is publisher for redis tht puts bunch of things to redis.
publisher.connect();


//uploadFile("prat/package.json", "/Users/pratikpotadar/Developer/vercel-clone/vercel/dist/output/1i69wevv8v/package.json")


const app = express();
app.use(cors());
app.use(express.json());


app.post("/deploy", async (req, res) => {
    const repoUrl = req.body.repoUrl;
    const id = generate();
    await simpleGit().clone(repoUrl, path.join(__dirname, `output/${id}`));
   
    const files=getAllFiles(path.join(__dirname, `output/${id}`));
    
    await Promise.all(
        files.map((file) => uploadFile(file.slice(__dirname.length + 1), file))
    );
    // put this to s3
    await publisher.hSet("status", id, "uploaded");
    await publisher.lPush("build-queue", id);


    res.json({
        id: id
    })

});

app.get("/status", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string" || !id) {
        res.status(400).json({ error: "id is required" });
        return;
    }
    const response = await publisher.hGet("status", id);
    res.json({
        status: response
    });
});

app.listen(3000);


