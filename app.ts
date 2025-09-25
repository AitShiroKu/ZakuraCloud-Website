// Orchestrator: สำหรับรัน microservices แบบ Process Isolation
import { spawn, ChildProcess, exec } from "child_process";
import path from "path";
import dotenv from "dotenv";
import chalk from "chalk";
import fs from "fs";

// โหลด .env file
dotenv.config();

interface ServiceProcess {
  name: string;
  process: ChildProcess;
}

const services: ServiceProcess[] = [];
const serverMode = process.env.SERVER_MODE || "ALL";

function logWithPrefix(prefix: string, data: any) {
  const timestamp = new Date().toLocaleTimeString();
  const coloredPrefix = chalk.cyan(`[${prefix}]`);
  console.log(`${chalk.gray(timestamp)} ${coloredPrefix} ${data}`);
}

const DATA_DIR = process.env.DATA_DIR || "./data";
function createDirectoryIfNotExists(dirPath: string): void {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      logWithPrefix("Orchestrator", `Directory "${dirPath}" does not exist.`);
      logWithPrefix("Orchestrator",`Creating directory "${dirPath}"...`);
      logWithPrefix("Orchestrator",`Directory "${dirPath}" created.`);
    }
    // if it already exists, do nothing
  } catch (error) {
    logWithPrefix("Orchestrator",`Failed to create directory "${dirPath}": ${error}`);
  }
}

createDirectoryIfNotExists(DATA_DIR);

function runServer(entry: string, mode: string): ChildProcess {
  const entryPath = path.resolve(__dirname, entry);
  logWithPrefix("Orchestrator", `Starting ${entryPath} with mode: ${mode}`);

  const child = spawn(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["ts-node", entryPath],
    {
      env: { ...process.env, SERVER_MODE: mode },
      stdio: ["inherit", "pipe", "pipe"], // pipe stdout/stderr for logging
      cwd: path.resolve(__dirname),
      shell: true,
    }
  );

  // รับ stdout และ format ด้วย prefix
  child.stdout?.on("data", (data: Buffer) => {
    data
      .toString()
      .split("\n")
      .forEach((line: string) => {
        if (line.trim()) {
          logWithPrefix(entry, line);
        }
      });
  });

  // รับ stderr และ format ด้วย prefix
  child.stderr?.on("data", (data: Buffer) => {
    data
      .toString()
      .split("\n")
      .forEach((line: string) => {
        if (line.trim()) {
          logWithPrefix(entry, chalk.red(line));
        }
      });
  });

  // จัดการ error
  child.on("error", (error) => {
    logWithPrefix(entry, chalk.red(`Error: ${error.message}`));
  });

  // จัดการเมื่อ process exit
  child.on("exit", (code, signal) => {
    logWithPrefix(
      entry,
      `Process exited with code ${code}${signal ? ` (signal: ${signal})` : ""}`
    );

    // ลบ service ที่จบการทำงานออกจาก array
    const index = services.findIndex((s) => s.process === child);
    if (index > -1) {
      services.splice(index, 1);
    }
  });

  return child;
}

import readline from "readline";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function startService(serviceName: "cloud" | "api") {
  const serviceMap = {
    cloud: {
      entry: path.join("utils", "cloud.ts"),
      mode: "CLOUD",
      name: "cloud.ts",
    },
    api: { entry: path.join("utils", "api.ts"), mode: "API", name: "api.ts" },
  };

  const serviceInfo = serviceMap[serviceName];
  if (!serviceInfo) {
    logWithPrefix("Orchestrator", `Unknown service: ${serviceName}`);
    return;
  }

  if (services.some((s) => s.name === serviceInfo.name)) {
    logWithPrefix("Orchestrator", `Service ${serviceInfo.name} is already running.`);
    return;
  }

  const process = runServer(serviceInfo.entry, serviceInfo.mode);
  services.push({ name: serviceInfo.name, process });
}

function stopService(serviceName: "cloud" | "api" | "all") {
  const stop = (service: ServiceProcess) => {
    logWithPrefix("Orchestrator", `Stopping ${service.name}...`);
    if (process.platform === "win32" && service.process.pid) {
      const command = `taskkill /PID ${service.process.pid} /T /F`;
      logWithPrefix("Orchestrator", `Executing: ${command}`);
      exec(command);
    } else {
      service.process.kill("SIGTERM");
    }
  };

  if (serviceName === "all") {
    [...services].forEach(stop);
    return;
  }

  const serviceMap = {
    cloud: "cloud.ts",
    api: "api.ts",
  };

  const serviceNameToStop = serviceMap[serviceName];
  const service = services.find((s) => s.name === serviceNameToStop);

  if (service) {
    stop(service);
  } else {
    logWithPrefix("Orchestrator", `Service ${serviceNameToStop} is not running.`);
  }
}

function restartService(serviceName: "cloud" | "api" | "all") {
  logWithPrefix("Orchestrator", `Restarting ${serviceName} service...`);
  stopService(serviceName);

  const checkInterval = setInterval(() => {
    const serviceMap = {
      cloud: "cloud.ts",
      api: "api.ts",
      all: ["cloud.ts", "api.ts"],
    };

    const serviceNames = Array.isArray(serviceMap[serviceName]) ? serviceMap[serviceName] : [serviceMap[serviceName]];
    const allStopped = serviceNames.every(name => !services.some(s => s.name === name));

    if (allStopped) {
      clearInterval(checkInterval);
      if (serviceName === "all") {
        startService("cloud");
        startService("api");
      } else {
        startService(serviceName);
      }
    }
  }, 120);
}

function shutdown() {
  logWithPrefix("Orchestrator", "Gracefully shutting down services...");
  rl.close();
  stopService("all");

  const checkInterval = setInterval(() => {
    if (services.length === 0) {
      clearInterval(checkInterval);
      logWithPrefix("Orchestrator", "All services stopped. Exiting...");
    }
  }, 120);
}

rl.on("line", (line) => {
  const [command, service] = line.trim().split("-");
  const serviceName = service?.replace("service", "") as "cloud" | "api" | "all";

  switch (command) {
    case "start":
      if (serviceName === "all") {
        startService("cloud");
        startService("api");
      } else {
        startService(serviceName);
      }
      break;
    case "stop":
      stopService(serviceName);
      break;
    case "restart":
        if (serviceName === "all") {
            restartService("all");
        } else {
            restartService(serviceName);
        }
      break;
    case "shutdown":
      shutdown();
      break;
    default:
      logWithPrefix("Orchestrator", `Unknown command: ${line}`);
  }
});

// จัดการ signal สำหรับการปิด process อย่างสวยงาม
process.on("SIGINT", shutdown);

// เริ่มต้น services ตาม SERVER_MODE
logWithPrefix("Orchestrator", `Starting services in mode: ${serverMode}`);
logWithPrefix("Orchestrator", "Enter 'start/stop/restart-[cloud/api/all]-service' or 'shutdown' to manage services.");

// รัน services ตาม SERVER_MODE
if (serverMode === "ALL" || serverMode === "CLOUD") {
  startService("cloud");
}

if (serverMode === "ALL" || serverMode === "API") {
  startService("api");
}
