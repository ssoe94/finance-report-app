import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { persistParserOutput } from "../repository";
import { parseWorkbookFromPath } from "./xlsx-parser";

const PARSER_VERSION = "xlsx-v0.1";

function ensureUploadDirectory() {
  const uploadsDir = path.join(process.cwd(), "storage", "uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });
  return uploadsDir;
}

async function persistWorkbookBuffer(buffer: Buffer, originalFileName: string) {
  const uploadsDir = ensureUploadDirectory();
  const fileHash = crypto.createHash("sha256").update(buffer).digest("hex");
  const safeName = originalFileName.replace(/[^\w.\-\u3131-\uD79D]+/g, "_");
  const fileName = `${Date.now()}_${safeName}`;
  const filePath = path.join(uploadsDir, fileName);
  await fs.promises.writeFile(filePath, buffer);
  return { fileHash, filePath };
}

export async function saveUploadedWorkbook(file: File) {
  const buffer = Buffer.from(await file.arrayBuffer());
  return persistWorkbookBuffer(buffer, file.name);
}

export async function parseWorkbook(filePath: string) {
  return parseWorkbookFromPath(filePath);
}

export async function ingestUploadedWorkbook(file: File) {
  const saved = await saveUploadedWorkbook(file);
  const parsed = await parseWorkbook(saved.filePath);

  const workbookId = persistParserOutput({
    fileHash: saved.fileHash,
    sourceFileName: file.name,
    sourcePath: saved.filePath,
    parserVersion: PARSER_VERSION,
    parsed
  });

  return {
    workbookId,
    monthCount: parsed.monthFacts.length,
    warnings: parsed.validation.filter((item) => item.severity === "warning")
      .length,
    savedPath: saved.filePath
  };
}

export async function ingestWorkbookFromPath(
  sourcePath: string,
  sourceFileName = path.basename(sourcePath)
) {
  const buffer = await fs.promises.readFile(sourcePath);
  const saved = await persistWorkbookBuffer(buffer, sourceFileName);
  const parsed = await parseWorkbook(saved.filePath);

  const workbookId = persistParserOutput({
    fileHash: saved.fileHash,
    sourceFileName,
    sourcePath: saved.filePath,
    parserVersion: PARSER_VERSION,
    parsed
  });

  return {
    workbookId,
    monthCount: parsed.monthFacts.length,
    warnings: parsed.validation.filter((item) => item.severity === "warning")
      .length,
    savedPath: saved.filePath
  };
}
