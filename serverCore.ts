import express, { Request, Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import cors from "cors";
import path from "path";
import fs from "fs";
import {
  config,
  getDataDir,
  validateConfig,
  logConfig,
  getLogDir,
} from "./config";
import { createThrottledStream } from "./utils/throttle";
import { Logger } from "./utils/logger";
import dotenv from "dotenv";

dotenv.config();

export type ServerMode = "CLOUD" | "API" | "ALL";

export function getServerMode(): ServerMode {
  const mode = (process.env.SERVER_MODE || "CLOUD").toUpperCase();
  if (mode === "API" || mode === "ALL") return mode as ServerMode;
  return "CLOUD";
}

export function createCloudApiServer(mode: ServerMode) {
  validateConfig();
  logConfig();

  // กำหนด serviceName log ตาม SERVER_MODE (CLOUD/API)
  const serviceName = (mode || "CLOUD").toUpperCase();
  const logPrefix = serviceName;
  const logger = new Logger(
    config.LOG_DIR,
    config.ENABLE_FILE_LOGGING,
    serviceName
  );

  const app = express();
  const serviceConfig = mode === "CLOUD" ? config.CLOUD : config.API;
  const PORT = serviceConfig.PORT;

  // Rate limiting configuration
  const limiter = rateLimit({
    windowMs: serviceConfig.RATE_LIMIT_WINDOW_MS,
    max: serviceConfig.RATE_LIMIT_MAX_REQUESTS,
    message: {
      error: "Too many requests from this IP, please try again later.",
      retryAfter: `${serviceConfig.RATE_LIMIT_WINDOW_MS / 1000} seconds`,
    },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use(limiter);
  const DATA_DIR = getDataDir();

  app.set("trust proxy", 1);
  if (config.ENABLE_HELMET) {
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            ...helmet.contentSecurityPolicy.getDefaultDirectives(),
            "script-src": [
              "'self'",
              "https://cdn.tailwindcss.com",
              "https://unpkg.com",
            ],
            "style-src": [
              "'self'",
              "'unsafe-inline'",
              "https://fonts.googleapis.com",
              "https://unpkg.com",
            ],
            "font-src": ["'self'", "https://fonts.gstatic.com"],
          },
        },
      })
    );
  }
  if (config.ENABLE_CORS) app.use(cors());
  app.use(express.json());
  app.use("/public", express.static(path.join(__dirname, "public")));

  // Request logging middleware: log incoming requests with IP, UA, query and source
  app.use((req: Request, res: Response, next: Function) => {
    try {
      const ip = (
        req.headers["x-forwarded-for"] ||
        req.ip ||
        req.connection?.remoteAddress ||
        ""
      ).toString();
      const userAgent = (req.get("User-Agent") || "").toString();
      const referer = (
        req.get("Referer") ||
        req.get("Referrer") ||
        ""
      ).toString();
      logger.info("Incoming HTTP request", {
        ip,
        method: req.method,
        url: req.originalUrl || req.url,
        query: req.query,
        userAgent,
        referer,
        endpoint: serviceName,
      });
    } catch (e) {
      // swallow logging errors
    }
    next();
  });

  // ... rest of the code remains unchanged ...

  function isSafePath(filePath: string): boolean {
    const normalizedPath = path.normalize(filePath);
    const requestedPath = path.resolve(DATA_DIR, normalizedPath);
    return requestedPath.startsWith(DATA_DIR);
  }

  function createFileStream(filePath: string): NodeJS.ReadableStream {
    const fileStream = fs.createReadStream(filePath);
    if (serviceConfig.ENABLE_SPEED_LIMIT) {
      const speedLimitBPS =
        serviceConfig.DOWNLOAD_SPEED_LIMIT_MBPS * 1024 * 1024;
      if (speedLimitBPS > 0) {
        return createThrottledStream(fileStream, speedLimitBPS);
      }
    }
    return fileStream;
  }

  function render404Page(req: Request, res: Response, filename?: string): void {
    const filePath = path.join(__dirname, "public", "404.html");
    // More robust HTML detection: prefer HTML when Accept contains text/html
    // or when Accept is '*/*' but User-Agent looks like a browser.
    function clientPrefersHtml(r: Request): boolean {
      const acceptHeader = r.headers["accept"];
      const ua = (r.get("User-Agent") || "").toString();
      if (acceptHeader) {
        const accept = Array.isArray(acceptHeader)
          ? acceptHeader.join(",")
          : String(acceptHeader);
        if (/\btext\/html\b/i.test(accept)) return true;
        if (
          /\bapplication\/json\b/i.test(accept) &&
          !/\btext\/html\b/i.test(accept)
        )
          return false;
        if (/\*\/\*/.test(accept)) {
          // If wildcard and UA looks like a browser, prefer HTML
          if (/mozilla|chrome|safari|firefox|edge/i.test(ua)) return true;
          return false;
        }
      }
      // Fallback: check User-Agent for browser hints
      return /mozilla|chrome|safari|firefox|edge/i.test(ua);
    }
    const acceptsHtml = clientPrefersHtml(req);
    if (acceptsHtml && fs.existsSync(filePath)) {
      let html = fs.readFileSync(filePath, "utf8");
      if (filename) {
        html = html.replace(
          'id="requestedFile">ไม่ระบุ',
          `id="requestedFile">${filename}`
        );
      }
      res
        .status(404)
        .setHeader("Content-Type", "text/html; charset=utf-8")
        .send(html);
    } else {
      // For API clients or when HTML is not accepted, return JSON
      res.status(404).json({
        error: "File not found",
        filename: filename || "not specified",
        message: "ไฟล์ที่คุณต้องการดาวน์โหลดไม่พบในระบบ",
      });
    }
  }

  function handleFileDownload(
    req: Request,
    res: Response,
    filename: string,
    endpointType: string
  ): void {
    try {
      if (!filename) {
        // If running in CLOUD mode, respond with the HTML 404 page for human/browser requests.
        if (mode === "CLOUD") {
          logger.warn(
            "Filename missing for CLOUD request; returning 404 page",
            {
              ip: req.ip || req.connection?.remoteAddress,
              endpoint: serviceName,
            }
          );
          render404Page(req, res);
          return;
        }
        // For API mode, require filename and return JSON error
        res.status(400).json({ error: "Filename is required" });
        return;
      }
      if (!isSafePath(filename)) {
        logger.warn("Invalid file path requested", {
          ip: req.ip || req.connection?.remoteAddress,
          filename,
          endpoint: serviceName,
        });
        res.status(403).json({ error: "Access denied: Invalid file path" });
        return;
      }
      const filePath = path.join(DATA_DIR, filename);
      const absolutePath = path.resolve(filePath);
      if (!absolutePath.startsWith(DATA_DIR)) {
        logger.warn("Path traversal attempt detected", {
          ip: req.ip || req.connection?.remoteAddress,
          filename,
          absolutePath,
          endpoint: serviceName,
        });
        res
          .status(403)
          .json({ error: "Access denied: Path traversal detected" });
        return;
      }
      if (!fs.existsSync(absolutePath)) {
        logger.warn("File not found", {
          ip: req.ip || req.connection?.remoteAddress,
          filename,
          endpoint: serviceName,
        });
        render404Page(req, res, filename);
        return;
      }
      const stat = fs.statSync(absolutePath);
      if (!stat.isFile()) {
        logger.warn("Requested path is not a file", {
          ip: req.ip || req.connection?.remoteAddress,
          filename,
          endpoint: serviceName,
        });
        res.status(400).json({ error: "Not a file" });
        return;
      }
      const fileSize = stat.size;
      const fileName = path.basename(absolutePath);
      const ext = path.extname(fileName).toLowerCase();
      const isDownload = req.query.download === "1";
      const isRaw = req.query.raw === "1";
      let contentType = "application/octet-stream";
      if (isRaw) {
        if ([".png", ".jpg", ".jpeg", ".gif", ".svg"].includes(ext))
          contentType = `image/${ext.replace(".", "")}`;
        else if ([".mp4", ".webm", ".mov"].includes(ext))
          contentType = "video/mp4";
        else if (ext === ".json") contentType = "application/json";
        else if (ext === ".txt") contentType = "text/plain";
        else if (ext === ".pdf") contentType = "application/pdf";
      }
      res.setHeader("Content-Type", contentType);
      const encodedFileName = encodeURIComponent(fileName);
      if (isDownload) {
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`
        );
      } else if (isRaw && contentType !== "application/octet-stream") {
        res.setHeader(
          "Content-Disposition",
          `inline; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`
        );
      } else {
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`
        );
      }
      res.setHeader("Content-Length", fileSize);
      res.setHeader("Cache-Control", "no-cache");
      if (serviceConfig.ENABLE_SPEED_LIMIT) {
        const speedLimitMBPS = serviceConfig.DOWNLOAD_SPEED_LIMIT_MBPS;
        if (speedLimitMBPS > 0) {
          res.setHeader("X-Download-Speed-Limit", `${speedLimitMBPS} MB/s`);
        }
      }
      const throttledStream = createFileStream(absolutePath);
      throttledStream.pipe(res);
      if (config.ENABLE_LOGGING && isDownload) {
        const speedLimited = serviceConfig.ENABLE_SPEED_LIMIT;
        logger.logDownload(req, filename, fileSize, endpointType, speedLimited);
      }
    } catch (error) {
      console.error("Error downloading file:", error);
      logger.error("Error downloading file", {
        filename,
        error: (error as Error).message,
      });
      res.status(500).json({ error: "Internal server error" });
    }
  }

  function isArchive(ext: string): boolean {
    return [".zip", ".rar", ".7z", ".tar", ".gz"].includes(ext);
  }

  // Explicit handler for /data and /data/ when no filename is provided
  app.get(["/data", "/data/"], (req: Request, res: Response) => {
    logger.warn("Filename missing in /data request (explicit route)", {
      ip: req.ip || req.connection?.remoteAddress,
      endpoint: serviceName,
    });
    if (mode === "CLOUD") {
      render404Page(req, res);
    } else {
      res.status(400).json({ error: "Filename is required" });
    }
  });

  // /data/:filename route with SERVER_MODE logic
  app.get("/data/:filename(*)", (req: Request, res: Response) => {
    const filename = req.params.filename;
    const filePath = path.join(DATA_DIR, filename);
    const ext = path.extname(filename).toLowerCase();
    // If filename is missing or empty, treat as missing file.
    if (!filename || filename.trim() === "") {
      logger.warn("Filename missing in /data/ request", {
        ip: req.ip || req.connection?.remoteAddress,
        endpoint: serviceName,
      });
      if (mode === "CLOUD") {
        // For CLOUD, return the HTML 404 page so browsers see a friendly error
        render404Page(req, res);
        return;
      } else {
        // For API mode, require filename and return JSON error
        res.status(400).json({ error: "Filename is required" });
        return;
      }
    }
    // Security check
    if (!isSafePath(filename) || !fs.existsSync(filePath)) {
      logger.warn("Requested file not found or unsafe path", {
        ip: req.ip || req.connection?.remoteAddress,
        filename,
        endpoint: serviceName,
      });
      render404Page(req, res, filename);
      return;
    }
    // CLOUD mode: show preview if client prefers HTML and no ?raw/?download
    function clientPrefersHtmlQuick(r: Request): boolean {
      const accept = r.headers["accept"];
      if (
        accept &&
        /\btext\/html\b/i.test(
          Array.isArray(accept) ? accept.join(",") : String(accept)
        )
      )
        return true;
      const ua = (r.get("User-Agent") || "").toString();
      return /mozilla|chrome|safari|firefox|edge/i.test(ua);
    }
    if (
      mode === "CLOUD" &&
      clientPrefersHtmlQuick(req) &&
      !req.query.raw &&
      !req.query.download
    ) {
      const stat = fs.statSync(filePath);
      const fileSizeMB = (stat.size / (1024 * 1024)).toFixed(2);
      const lastModified = stat.mtime.toLocaleString();
      let fileIcon = "🗂️";
      if (isArchive(ext)) fileIcon = "📦";
      else if ([".png", ".jpg", ".jpeg", ".gif", ".svg"].includes(ext))
        fileIcon = "🏞️";
      else if (ext === ".json") fileIcon = "🗒️";
      else if (ext === ".txt") fileIcon = "📄";
      else if (ext === ".pdf") fileIcon = "📑";
      else if ([".mp4", ".webm", ".mov"].includes(ext)) fileIcon = "🎬";
      let previewContent = "";
      const encodedFilename = encodeURIComponent(filename);
      const displayFilename = path.basename(filename);
      if ([".png", ".jpg", ".jpeg", ".gif", ".svg"].includes(ext)) {
        previewContent = `<img src="/data/${encodedFilename}?raw=1" alt="Preview of ${displayFilename}">`;
      } else if (ext === ".json" || ext === ".txt") {
        const content = fs.readFileSync(filePath, "utf8");
        previewContent = `<pre style="white-space: pre-wrap; word-break: break-all;">${
          content.length > 5000
            ? "File too large to preview."
            : content.replace(/</g, "&lt;").replace(/>/g, "&gt;")
        }</pre>`;
      } else if ([".mp4", ".webm", ".mov"].includes(ext)) {
        previewContent = `<video src="/data/${encodedFilename}?raw=1" controls></video>`;
      } else if (ext === ".pdf") {
        previewContent = `<div style="text-align: center; color: #555;">
                            <div style="font-size: 4em; margin-bottom: 0.2em;">📑</div>
                            <p>PDF previews are not directly supported.</p>
                            <p>Please use the <b>Raw View</b> or <b>Download</b> button.</p>
                          </div>`;
      } else if (isArchive(ext)) {
        previewContent = `<div style="font-size:4em;">📦</div><div>Archive file cannot be previewed.</div>`;
      } else {
        previewContent = `<div style="font-size:2em;">🗂️</div><div>File preview not supported for this file type.</div>`;
      }
      const templatePath = path.join(__dirname, "public", "preview.html");
      let html = fs.readFileSync(templatePath, "utf8");
      html = html
        .replace(/{{filename}}/g, displayFilename)
        .replace(/{{fileIcon}}/g, fileIcon)
        .replace(/{{fileSizeMB}}/g, fileSizeMB)
        .replace(/{{fileType}}/g, ext.replace(".", "").toUpperCase())
        .replace(/{{lastModified}}/g, lastModified)
        .replace(/{{previewContent}}/g, previewContent)
        .replace(
          /{{rawLink}}/g,
          `${req.protocol}://${req.get("host")}/data/${encodedFilename}?raw=1`
        )
        .replace(
          /{{downloadLink}}/g,
          `${req.protocol}://${req.get("host")}/data/${encodedFilename}`
        )
        .replace('{{apiLink}}', `https://api.zakuranetwork.online/data/${encodedFilename}`);
      res.send(html);
      return;
    }
    // API mode: always download (no preview)
    if (mode === "API") {
      handleFileDownload(req, res, filename, "API Data Download");
      return;
    }
    // ALL mode: auto-detect (preview for browser, download for API/curl)
    if (mode === "ALL") {
      if (
        clientPrefersHtmlQuick(req) &&
        !req.query.raw &&
        !req.query.download
      ) {
        // Like CLOUD
        const stat = fs.statSync(filePath);
        const fileSizeMB = (stat.size / (1024 * 1024)).toFixed(2);
        const lastModified = stat.mtime.toLocaleString();
        let fileIcon = "🗂️";
        if (isArchive(ext)) fileIcon = "📦";
        else if ([".png", ".jpg", ".jpeg", ".gif", ".svg"].includes(ext))
          fileIcon = "🏞️";
        else if (ext === ".json") fileIcon = "🗒️";
        else if (ext === ".txt") fileIcon = "📄";
        else if (ext === ".pdf") fileIcon = "📑";
        else if ([".mp4", ".webm", ".mov"].includes(ext)) fileIcon = "🎬";
        let previewContent = "";
        const encodedFilename = encodeURIComponent(filename);
        const displayFilename = path.basename(filename);
        if ([".png", ".jpg", ".jpeg", ".gif", ".svg"].includes(ext)) {
          previewContent = `<img src="/data/${encodedFilename}?raw=1" alt="Preview of ${displayFilename}">`;
        } else if (ext === ".json" || ext === ".txt") {
          const content = fs.readFileSync(filePath, "utf8");
          previewContent = `<pre style="white-space: pre-wrap; word-break: break-all;">${
            content.length > 5000
              ? "File too large to preview."
              : content.replace(/</g, "&lt;").replace(/>/g, "&gt;")
          }</pre>`;
        } else if ([".mp4", ".webm", ".mov"].includes(ext)) {
          previewContent = `<video src="/data/${encodedFilename}?raw=1" controls></video>`;
        } else if (ext === ".pdf") {
          previewContent = `<div style="text-align: center; color: #555;">
                              <div style="font-size: 4em; margin-bottom: 0.2em;">📑</div>
                              <p>PDF previews are not directly supported.</p>
                              <p>Please use the <b>Raw View</b> or <b>Download</b> button.</p>
                            </div>`;
        } else if (isArchive(ext)) {
          previewContent = `<div style="font-size:4em;">📦</div><div>Archive file cannot be previewed.</div>`;
        } else {
          previewContent = `<div style="font-size:2em;">🗂️</div><div>File preview not supported for this file type.</div>`;
        }
        const templatePath = path.join(__dirname, "public", "preview.html");
        let html = fs.readFileSync(templatePath, "utf8");
        html = html
          .replace(/{{filename}}/g, displayFilename)
          .replace(/{{fileIcon}}/g, fileIcon)
          .replace(/{{fileSizeMB}}/g, fileSizeMB)
          .replace(/{{fileType}}/g, ext.replace(".", "").toUpperCase())
          .replace(/{{lastModified}}/g, lastModified)
          .replace(/{{previewContent}}/g, previewContent)
          .replace(
            /{{rawLink}}/g,
            `${req.protocol}://${req.get("host")}/data/${encodedFilename}?raw=1`
          )
          .replace(
            /{{downloadLink}}/g,
            `${req.protocol}://${req.get("host")}/data/${encodedFilename}`
          )
          .replace('{{apiLink}}', `${req.protocol}://https://api.zakuranetwork.online/data/${encodedFilename}`);
        res.send(html);
        return;
      } else {
        // Like API
        handleFileDownload(req, res, filename, "ALL Data Download");
        return;
      }
    }
    // Fallback: default to download
    handleFileDownload(req, res, filename, "Data Download");
  });

  app.get("/", (req: Request, res: Response) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
  });

  app.use((err: Error, req: Request, res: Response, next: Function) => {
    console.error("Unhandled error:", err);
    logger.error("Unhandled error", { error: err.message, stack: err.stack });
    res.status(500).json({ error: "Internal server error" });
  });

  app.use("*", (req: Request, res: Response) => {
    render404Page(req, res);
  });

  app.listen(PORT, () => {
    console.log(`🚀 [${logPrefix}] Server running at http://localhost:${PORT}`);
    console.log(
      `📝 File logging: ${config.ENABLE_LOGGING ? "Enabled" : "Disabled"}`
    );
    console.log(`📁 Data directory: ${DATA_DIR}`);
    console.log(`📂 Log directory: ${getLogDir()}`);
    console.log(
      `📊 Rate Limit: ${serviceConfig.RATE_LIMIT_MAX_REQUESTS} requests per ${
        serviceConfig.RATE_LIMIT_WINDOW_MS / 1000
      }s per IP`
    );
    console.log(
      `⚡ Download Speed Limit: ${
        serviceConfig.ENABLE_SPEED_LIMIT
          ? `${serviceConfig.DOWNLOAD_SPEED_LIMIT_MBPS} MB/s`
          : "Disabled"
      }`
    );
    logger.info("Server started", {
      port: PORT,
      dataDir: DATA_DIR,
      logDir: getLogDir(),
    });
  });

  return app;
}
