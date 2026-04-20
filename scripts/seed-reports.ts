import fs from "node:fs";
import path from "node:path";
import { ingestWorkbookFromPath } from "../lib/server/parser";

async function main() {
  const reportsDir = path.join(process.cwd(), "reports");

  if (!fs.existsSync(reportsDir)) {
    throw new Error(`Reports directory not found: ${reportsDir}`);
  }

  const workbookPaths = fs
    .readdirSync(reportsDir)
    .filter((fileName) => fileName.toLowerCase().endsWith(".xlsx"))
    .sort()
    .map((fileName) => path.join(reportsDir, fileName));

  if (workbookPaths.length === 0) {
    console.log("No report workbooks found under reports/.");
    return;
  }

  console.log(`Seeding ${workbookPaths.length} workbook(s) from reports/...`);

  for (const workbookPath of workbookPaths) {
    const fileName = path.basename(workbookPath);
    const result = await ingestWorkbookFromPath(workbookPath, fileName);
    console.log(
      `${fileName}: workbook=${result.workbookId} months=${result.monthCount} warnings=${result.warnings}`
    );
  }

  console.log("Report seed completed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
