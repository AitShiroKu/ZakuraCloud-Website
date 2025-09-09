import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { Request, Response } from 'express';
import { config, getDataDir, validateConfig, logConfig, getDownloadSpeedLimitBPS, getLogDir } from './config';
import { createThrottledStream } from './utils/throttle';
import { logger } from './utils/logger';
import dotenv from 'dotenv';

dotenv.config();

// Validate and log config
validateConfig();
logConfig();

const app = express();
const PORT = config.PORT;
const DATA_DIR = getDataDir();

// Trust proxy for rate limiting (fixes X-Forwarded-For header issue)
app.set('trust proxy', 1);

// Security middleware
if (config.ENABLE_HELMET) {
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'script-src': ["'self'", 'https://cdn.tailwindcss.com'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com'],
        },
      },
    })
  );
}
if (config.ENABLE_CORS) app.use(cors());
app.use(express.json());

// Serve static files from public directory
app.use('/public', express.static(path.join(__dirname, 'public')));

// Rate limiting: config.RATE_LIMIT_MAX_REQUESTS requests per config.RATE_LIMIT_WINDOW_MS per IP
const limiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  max: config.RATE_LIMIT_MAX_REQUESTS,
  message: {
    error: 'Too many requests from this IP, please try again later.',
    retryAfter: `${config.RATE_LIMIT_WINDOW_MS / 1000} seconds`
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(limiter);

// Security function to check if file path is safe
function isSafePath(filePath: string): boolean {
  const normalizedPath = path.normalize(filePath);
  const requestedPath = path.resolve(DATA_DIR, normalizedPath);
  
  // Check if the requested path is within the data directory
  return requestedPath.startsWith(DATA_DIR);
}

// Security function to get safe filename
function getSafeFilename(filename: string): string {
  // Remove any path traversal attempts
  return path.basename(filename);
}

// Helper function to create throttled file stream
function createFileStream(filePath: string): NodeJS.ReadableStream {
  const fileStream = fs.createReadStream(filePath);

  if (config.ENABLE_SPEED_LIMIT) {
    const speedLimitBPS = getDownloadSpeedLimitBPS();
    if (speedLimitBPS > 0) {
      return createThrottledStream(fileStream, speedLimitBPS);
    }
  }

  return fileStream;
}

// Helper function to render 404 page
function render404Page(res: Response, filename?: string): void {
  const filePath = path.join(__dirname, 'public', '404.html');
  
  if (fs.existsSync(filePath)) {
    let html = fs.readFileSync(filePath, 'utf8');
    
    // Replace filename placeholder if provided
    if (filename) {
      html = html.replace('id="requestedFile">ไม่ระบุ', `id="requestedFile">${filename}`);
    }
    
    res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
  } else {
    // Fallback to JSON if HTML file doesn't exist
    res.status(404).json({ 
      error: 'File not found',
      filename: filename || 'not specified',
      message: 'ไฟล์ที่คุณต้องการดาวน์โหลดไม่พบในระบบ'
    });
  }
}

// Helper function to handle file download (reusable for different endpoints)
function handleFileDownload(req: Request, res: Response, filename: string, endpointType: string): void {
  try {
    if (!filename) {
      res.status(400).json({ error: 'Filename is required' });
      return;
    }
    
    // Security check
    if (!isSafePath(filename)) {
      res.status(403).json({ error: 'Access denied: Invalid file path' });
      return;
    }
    
    const filePath = path.join(DATA_DIR, filename);
    const absolutePath = path.resolve(filePath);
    
    // Additional security check
    if (!absolutePath.startsWith(DATA_DIR)) {
      res.status(403).json({ error: 'Access denied: Path traversal detected' });
      return;
    }
    
    // Check if file exists
    if (!fs.existsSync(absolutePath)) {
      render404Page(res, filename);
      return;
    }
    
    // Check if it's a file (not directory)
    const stat = fs.statSync(absolutePath);
    if (!stat.isFile()) {
      res.status(400).json({ error: 'Not a file' });
      return;
    }
    
    // Get file info
    const fileSize = stat.size;
    const fileName = path.basename(absolutePath);
    
    // Set appropriate headers
    const ext = path.extname(fileName).toLowerCase();
    const isDownload = req.query.download === '1';
    const isRaw = req.query.raw === '1';
    let contentType = 'application/octet-stream';
    if (isRaw) {
      if ([ '.png', '.jpg', '.jpeg', '.gif', '.svg' ].includes(ext)) contentType = `image/${ext.replace('.', '')}`;
      else if ([ '.mp4', '.webm', '.mov' ].includes(ext)) contentType = 'video/mp4';
      else if (ext === '.json') contentType = 'application/json';
      else if (ext === '.txt') contentType = 'text/plain';
      else if (ext === '.pdf') contentType = 'application/pdf';
    }
    res.setHeader('Content-Type', contentType);
    const encodedFileName = encodeURIComponent(fileName);
    if (isDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`);
    } else if (isRaw && contentType !== 'application/octet-stream') {
      res.setHeader('Content-Disposition', `inline; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`);
    } else {
      res.setHeader('Content-Disposition', `attachment; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`);
    }
    res.setHeader('Content-Length', fileSize);
    res.setHeader('Cache-Control', 'no-cache');

    // Add speed limit info to headers if enabled
    if (config.ENABLE_SPEED_LIMIT) {
      const speedLimitBPS = getDownloadSpeedLimitBPS();
      if (speedLimitBPS > 0) {
        res.setHeader('X-Download-Speed-Limit', `${Math.round(speedLimitBPS / 1024 / 1024)} MB/s`);
      }
    }

    // Create throttled stream and pipe to response
    const throttledStream = createFileStream(absolutePath);
    throttledStream.pipe(res);

    // Log download only if isDownload
    if (config.ENABLE_LOGGING && isDownload) {
      const speedLimited = config.ENABLE_SPEED_LIMIT;
      logger.logDownload(req, filename, fileSize, endpointType, speedLimited);
    }
    
  } catch (error) {
    console.error('Error downloading file:', error);
    logger.error('Error downloading file', { filename, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error' });
  }
}
// Check if file is an archive
function isArchive(ext: string): boolean {
  return ['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext);
}

// Preview/Download endpoint
app.get('/data/:filename(*)', (req: Request, res: Response) => {
  const filename = req.params.filename;
  const filePath = path.join(DATA_DIR, filename);
  const ext = path.extname(filename).toLowerCase();

  // Security check
  if (!isSafePath(filename) || !fs.existsSync(filePath)) {
    render404Page(res, filename);
    return;
  }

  // If browser requests HTML (preview)
  if (req.accepts('html') && !req.query.raw && !req.query.download) {
    const stat = fs.statSync(filePath);
    const fileSizeMB = (stat.size / (1024 * 1024)).toFixed(2);
    const lastModified = stat.mtime.toLocaleString();
    let fileIcon = '🗂️';
    if (isArchive(ext)) fileIcon = '📦';
    else if ([ '.png', '.jpg', '.jpeg', '.gif', '.svg' ].includes(ext)) fileIcon = '🏞️';
    else if (ext === '.json') fileIcon = '🗒️';
    else if (ext === '.txt') fileIcon = '📄';
    else if (ext === '.pdf') fileIcon = '📑';
    else if ([ '.mp4', '.webm', '.mov' ].includes(ext)) fileIcon = '🎬';

    // Build previewContent
    let previewContent = '';
    const encodedFilename = encodeURIComponent(filename);
    if ([ '.png', '.jpg', '.jpeg', '.gif', '.svg' ].includes(ext)) {
      // FIX: Correctly insert the filename into the src attribute
      previewContent = `<img src="/data/${encodedFilename}?raw=1" alt="Preview of ${filename}">`;
    } else if (ext === '.json' || ext === '.txt') {
      const content = fs.readFileSync(filePath, 'utf8');
      // Added pre-wrap for better text formatting
      previewContent = `<pre style="white-space: pre-wrap; word-break: break-all;">${content.length > 5000 ? 'File too large to preview.' : content.replace(/</g,'&lt;').replace(/>/g,'&gt;')}</pre>`;
    } else if ([ '.mp4', '.webm', '.mov' ].includes(ext)) {
      previewContent = `<video src="/data/${encodedFilename}?raw=1" controls></video>`;
    } else if (ext === '.pdf') {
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

    const templatePath = path.join(__dirname, 'public', 'preview.html');
    let html = fs.readFileSync(templatePath, 'utf8');
    html = html.replace(/{{filename}}/g, filename)
      .replace(/{{fileIcon}}/g, fileIcon)
      .replace(/{{fileSizeMB}}/g, fileSizeMB)
      .replace(/{{fileType}}/g, ext.replace('.', '').toUpperCase())
      .replace(/{{lastModified}}/g, lastModified)
      .replace(/{{previewContent}}/g, previewContent)
      .replace(/{{rawLink}}/g, `${req.protocol}://${req.get('host')}/data/${encodedFilename}?raw=1`)
      .replace(/{{downloadLink}}/g, `${req.protocol}://${req.get('host')}/data/${encodedFilename}`);
    res.send(html);
    return;
  }

  // If ?raw=1 or ?download=1 or API call, send file directly
  if (req.query.raw === '1' || req.query.download === '1' || !req.accepts('html')) {
    handleFileDownload(req, res, filename, 'Data Download');
    return;
  }

  // Default: show preview if possible, else download
  handleFileDownload(req, res, filename, 'Data Download');
});

// Root endpoint (landing page)
app.get('/', (req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((err: Error, req: Request, res: Response, next: Function) => {
  console.error('Unhandled error:', err);
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

// 404 handler - redirect to custom 404 page
app.use('*', (req: Request, res: Response) => {
  render404Page(res);
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Cloud API Server running at http://localhost:${PORT}`);
  console.log(`📝 File logging: ${config.ENABLE_LOGGING ? 'Enabled' : 'Disabled'}`);
  console.log(`📁 Data directory: ${DATA_DIR}`);
  console.log(`📂 Log directory: ${getLogDir()}`);
  console.log(`📊 Rate Limit: ${config.RATE_LIMIT_MAX_REQUESTS} requests per ${config.RATE_LIMIT_WINDOW_MS / 1000}s per IP`);
  console.log(`⚡ Download Speed Limit: ${config.ENABLE_SPEED_LIMIT ? `${config.DOWNLOAD_SPEED_LIMIT_MBPS} MB/s` : 'Disabled'}`);
  logger.info('Server started', {
    port: PORT,
    dataDir: DATA_DIR,
    logDir: getLogDir()
  });
});

export default app;
