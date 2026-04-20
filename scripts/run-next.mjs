import { existsSync, rmSync } from "node:fs";
import { spawn, execSync } from "node:child_process";
import path from "node:path";

const command = process.argv[2];
const cwd = process.cwd();

if (!command || !["dev", "build", "start"].includes(command)) {
  console.error("Usage: node scripts/run-next.mjs <dev|build|start>");
  process.exit(1);
}

const distDir =
  command === "dev" ? ".next-dev" : ".next-build";

function listNextDevProcesses() {
  try {
    const output = execSync("ps -axo pid=,command=", {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    });

    return output
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(\d+)\s+(.*)$/);
        if (!match) {
          return null;
        }

        return {
          pid: Number(match[1]),
          command: match[2]
        };
      })
      .filter((entry) => entry !== null)
      .filter(
        (entry) =>
          entry.pid !== process.pid &&
          entry.command.includes(cwd) &&
          entry.command.includes("next dev")
      );
  } catch {
    return [];
  }
}

if (command === "dev") {
  const runningDevProcesses = listNextDevProcesses();

  if (runningDevProcesses.length > 0) {
    console.error("Another `next dev` process is already running for this workspace.");
    console.error(
      `Stop it first, then run dev again. Running PID: ${runningDevProcesses[0].pid}`
    );
    process.exit(1);
  }
}

if (command === "build" && existsSync(path.join(cwd, distDir))) {
  rmSync(path.join(cwd, distDir), { recursive: true, force: true });
}

const child = spawn(
  process.execPath,
  [path.join(cwd, "node_modules", "next", "dist", "bin", "next"), command],
  {
    cwd,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_DIST_DIR: distDir
    }
  }
);

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});
