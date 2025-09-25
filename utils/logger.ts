import fs from 'fs';
import path from 'path';

export interface LogEntry {
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'DOWNLOAD';
  message: string;
  ip?: string;
  filename?: string;
  fileSize?: number;
  userAgent?: string;
  endpoint?: string;
  error?: string;
  stack?: string;
  [key: string]: any; // Allow additional properties
}

export class Logger {
  private logDir: string;
  private enableFileLogging: boolean;
  private serviceName: string;

  constructor(logDir: string = './logs', enableFileLogging: boolean = true, serviceName: string = 'CLOUD') {
    this.logDir = logDir;
    this.enableFileLogging = enableFileLogging;
    this.serviceName = serviceName.toUpperCase();
    this.ensureLogDirectory();
  }

  private ensureLogDirectory(): void {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  private getLogFileName(): string {
    const now = new Date();
    const date = now.toISOString().split('T')[0]; // YYYY-MM-DD
    const prefix = process.env[`${this.serviceName}_LOG_FILE_PREFIX`] || this.serviceName.toLowerCase();
    return `${prefix}-${date}.log`;
  }

  private formatLogEntry(entry: LogEntry, forConsole: boolean = false): string {
    // Emoji and color for console
    const levelEmoji: Record<string, string> = {
      INFO: 'ℹ️',
      WARN: '⚠️',
      ERROR: '❌',
      DOWNLOAD: '⬇️',
    };
    // Color functions for each part
    const colorFns = {
      timestamp: (msg: string) => `\x1b[90m${msg}\x1b[0m`, // gray
      level: {
        INFO: (msg: string) => `\x1b[32m${msg}\x1b[0m`, // green
        WARN: (msg: string) => `\x1b[33m${msg}\x1b[0m`, // yellow
        ERROR: (msg: string) => `\x1b[31m${msg}\x1b[0m`, // red
        DOWNLOAD: (msg: string) => `\x1b[36m${msg}\x1b[0m`, // blue/cyan
      },
      message: {
        INFO: (msg: string) => `\x1b[37m${msg}\x1b[0m`, // white
        WARN: (msg: string) => `\x1b[33m${msg}\x1b[0m`,
        ERROR: (msg: string) => `\x1b[31m${msg}\x1b[0m`,
        DOWNLOAD: (msg: string) => `\x1b[36m${msg}\x1b[0m`,
      }
    };

  const base = `${colorFns.timestamp(entry.timestamp)} | ${this.serviceName} | ${colorFns.level[entry.level](entry.level)}`;
    const details = [
      colorFns.message[entry.level](entry.message),
      entry.ip ? `IP: ${entry.ip}` : '',
      entry.filename ? `File: ${entry.filename}` : '',
      entry.fileSize ? `Size: ${entry.fileSize} bytes` : '',
      entry.userAgent ? `UA: ${entry.userAgent}` : '',
      entry.endpoint ? `Endpoint: ${entry.endpoint}` : '',
      entry.error ? `Error: ${entry.error}` : '',
      entry.stack ? `Stack: ${entry.stack}` : '',
    ].filter(Boolean).join(' | ');

    if (forConsole) {
      const emoji = levelEmoji[entry.level] || '';
      return `${emoji} ${base} | ${details}`;
    } else {
      // For file, add clear separation and structured format
      return [
        '---',
        `Time: ${entry.timestamp}`,
        `Service: ${this.serviceName}`,
        `Level: ${entry.level}`,
        `Message: ${entry.message}`,
        entry.ip ? `IP: ${entry.ip}` : '',
        entry.filename ? `File: ${entry.filename}` : '',
        entry.fileSize ? `Size: ${entry.fileSize} bytes` : '',
        entry.userAgent ? `UA: ${entry.userAgent}` : '',
        entry.endpoint ? `Endpoint: ${entry.endpoint}` : '',
        entry.error ? `Error: ${entry.error}` : '',
        entry.stack ? `Stack: ${entry.stack}` : '',
        '---',
      ].filter(Boolean).join('\n');
    }
  }

  private writeToFile(logEntry: string): void {
    if (!this.enableFileLogging) return;

    try {
      const logFile = path.join(this.logDir, this.getLogFileName());
      const logLine = logEntry + '\n';
      
      fs.appendFileSync(logFile, logLine, 'utf8');
    } catch (error) {
      console.error('Error writing to log file:', error);
    }
  }

  private log(level: LogEntry['level'], message: string, data?: Partial<LogEntry>): void {
    const entry: LogEntry = {
      timestamp: new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString(),
      level,
      message,
      ...data
    };

  const logEntryFile = this.formatLogEntry(entry, false);
  const logEntryConsole = this.formatLogEntry(entry, true);
  // Write to file
  this.writeToFile(logEntryFile);
  // Log to console with color and emoji
  console.log(logEntryConsole);
  }

  info(message: string, data?: Partial<LogEntry>): void {
    this.log('INFO', message, data);
  }

  warn(message: string, data?: Partial<LogEntry>): void {
    this.log('WARN', message, data);
  }

  error(message: string, data?: Partial<LogEntry>): void {
    this.log('ERROR', message, data);
  }

  download(message: string, data?: Partial<LogEntry>): void {
    this.log('DOWNLOAD', message, data);
  }

  // Special method for download logs
  logDownload(req: any, filename: string, fileSize: number, endpointType: string, speedLimited: boolean = false): void {
    const userAgent = req.get('User-Agent') || 'Unknown';
    const ip = req.ip || req.connection?.remoteAddress || 'Unknown';
    
    this.download(`Download completed`, {
      ip,
      filename,
      fileSize,
      userAgent,
      endpoint: endpointType,
      message: `Download completed${speedLimited ? ' [⚡Speed Limited]' : ''}`
    });
  }

  // Method to get log files list
  getLogFiles(): string[] {
    try {
      if (!fs.existsSync(this.logDir)) {
        return [];
      }
      
      const files = fs.readdirSync(this.logDir);
      return files
        .filter(file => file.endsWith('.log'))
        .sort()
        .reverse(); // Most recent first
    } catch (error) {
      console.error('Error reading log directory:', error);
      return [];
    }
  }

  // Method to read log file content
  readLogFile(filename: string, lines: number = 100): string[] {
    try {
      const logFile = path.join(this.logDir, filename);
      
      if (!fs.existsSync(logFile)) {
        return [];
      }
      
      const content = fs.readFileSync(logFile, 'utf8');
      const linesArray = content.split('\n').filter(line => line.trim());
      
      // Return last N lines
      return linesArray.slice(-lines);
    } catch (error) {
      console.error('Error reading log file:', error);
      return [];
    }
  }

  // Method to get log statistics
  getLogStats(): { totalFiles: number; totalSize: number; oldestFile?: string; newestFile?: string } {
    try {
      const files = this.getLogFiles();
      let totalSize = 0;
      let oldestFile: string | undefined;
      let newestFile: string | undefined;

      files.forEach(filename => {
        const filePath = path.join(this.logDir, filename);
        const stats = fs.statSync(filePath);
        totalSize += stats.size;
        
        if (!oldestFile || filename < oldestFile) {
          oldestFile = filename;
        }
        if (!newestFile || filename > newestFile) {
          newestFile = filename;
        }
      });

      return {
        totalFiles: files.length,
        totalSize,
        oldestFile,
        newestFile
      };
    } catch (error) {
      console.error('Error getting log stats:', error);
      return { totalFiles: 0, totalSize: 0 };
    }
  }

  // Method to clean old log files (keep last N days)
  cleanOldLogs(daysToKeep: number = 30): void {
    try {
      const files = this.getLogFiles();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
      
      files.forEach(filename => {
        // Extract date from filename (cloud-api-YYYY-MM-DD.log)
        const dateMatch = filename.match(/cloud-api-(\d{4}-\d{2}-\d{2})\.log/);
        if (dateMatch) {
          const fileDate = new Date(dateMatch[1]);
          if (fileDate < cutoffDate) {
            const filePath = path.join(this.logDir, filename);
            fs.unlinkSync(filePath);
            console.log(`Deleted old log file: ${filename}`);
          }
        }
      });
    } catch (error) {
      console.error('Error cleaning old logs:', error);
    }
  }
}

// Create default logger instance
export const logger = new Logger(); 