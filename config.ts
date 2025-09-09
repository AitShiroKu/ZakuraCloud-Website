import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config();

export interface Config {
  // Server Configuration
  PORT: number;
  DATA_DIR: string;
  
  // Rate Limiting Configuration
  RATE_LIMIT_WINDOW_MS: number;
  RATE_LIMIT_MAX_REQUESTS: number;
  
  // Security Configuration
  ENABLE_CORS: boolean;
  ENABLE_HELMET: boolean;
  
  // Logging Configuration
  ENABLE_LOGGING: boolean;
  ENABLE_FILE_LOGGING: boolean;
  LOG_LEVEL: string;
  LOG_DIR: string;
  LOG_RETENTION_DAYS: number;
  
  // Download Speed Limiting Configuration
  ENABLE_SPEED_LIMIT: boolean;
  DOWNLOAD_SPEED_LIMIT_KBPS: number; // Kilobytes per second
  DOWNLOAD_SPEED_LIMIT_MBPS: number; // Megabytes per second
}

// Default configuration
const defaultConfig: Config = {
  // Server Configuration
  PORT: 3000,
  DATA_DIR: './data',
  
  // Rate Limiting Configuration
  RATE_LIMIT_WINDOW_MS: 60 * 1000, // 1 minute
  RATE_LIMIT_MAX_REQUESTS: 1024,
  
  // Security Configuration
  ENABLE_CORS: true,
  ENABLE_HELMET: true,
  
  // Logging Configuration
  ENABLE_LOGGING: true,
  ENABLE_FILE_LOGGING: true,
  LOG_LEVEL: 'info',
  LOG_DIR: './logs',
  LOG_RETENTION_DAYS: 30,
  
  // Download Speed Limiting Configuration
  ENABLE_SPEED_LIMIT: true,
  DOWNLOAD_SPEED_LIMIT_KBPS: 1024, // 1 MB/s default
  DOWNLOAD_SPEED_LIMIT_MBPS: 1 // 1 MB/s default
};

// Load configuration from environment variables
export const config: Config = {
  // Server Configuration
  PORT: parseInt(process.env.PORT || defaultConfig.PORT.toString()),
  DATA_DIR: process.env.DATA_DIR || defaultConfig.DATA_DIR,
  
  // Rate Limiting Configuration
  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || defaultConfig.RATE_LIMIT_WINDOW_MS.toString()),
  RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || defaultConfig.RATE_LIMIT_MAX_REQUESTS.toString()),
  
  // Security Configuration
  ENABLE_CORS: process.env.ENABLE_CORS !== 'false',
  ENABLE_HELMET: process.env.ENABLE_HELMET !== 'false',
  
  // Logging Configuration
  ENABLE_LOGGING: process.env.ENABLE_LOGGING !== 'false',
  ENABLE_FILE_LOGGING: process.env.ENABLE_FILE_LOGGING !== 'false',
  LOG_LEVEL: process.env.LOG_LEVEL || defaultConfig.LOG_LEVEL,
  LOG_DIR: process.env.LOG_DIR || defaultConfig.LOG_DIR,
  LOG_RETENTION_DAYS: parseInt(process.env.LOG_RETENTION_DAYS || defaultConfig.LOG_RETENTION_DAYS.toString()),
  
  // Download Speed Limiting Configuration
  ENABLE_SPEED_LIMIT: process.env.ENABLE_SPEED_LIMIT !== 'false',
  DOWNLOAD_SPEED_LIMIT_KBPS: parseInt(process.env.DOWNLOAD_SPEED_LIMIT_KBPS || defaultConfig.DOWNLOAD_SPEED_LIMIT_KBPS.toString()),
  DOWNLOAD_SPEED_LIMIT_MBPS: parseInt(process.env.DOWNLOAD_SPEED_LIMIT_MBPS || defaultConfig.DOWNLOAD_SPEED_LIMIT_MBPS.toString())
};

// Helper function to get absolute data directory path
export function getDataDir(): string {
  return path.resolve(config.DATA_DIR);
}

// Helper function to get absolute log directory path
export function getLogDir(): string {
  return path.resolve(config.LOG_DIR);
}

// Helper function to get download speed limit in bytes per second
export function getDownloadSpeedLimitBPS(): number {
  if (!config.ENABLE_SPEED_LIMIT) return 0; // No limit
  return config.DOWNLOAD_SPEED_LIMIT_MBPS * 1024 * 1024; // Convert MB/s to bytes/s
}

// Helper function to validate configuration
export function validateConfig(): void {
  if (config.PORT < 1 || config.PORT > 65535) {
    throw new Error(`Invalid PORT: ${config.PORT}. Must be between 1 and 65535`);
  }
  
  if (config.RATE_LIMIT_WINDOW_MS < 1000) {
    throw new Error(`Invalid RATE_LIMIT_WINDOW_MS: ${config.RATE_LIMIT_WINDOW_MS}. Must be at least 1000ms`);
  }
  
  if (config.RATE_LIMIT_MAX_REQUESTS < 1) {
    throw new Error(`Invalid RATE_LIMIT_MAX_REQUESTS: ${config.RATE_LIMIT_MAX_REQUESTS}. Must be at least 1`);
  }
  
  if (config.DOWNLOAD_SPEED_LIMIT_KBPS < 1) {
    throw new Error(`Invalid DOWNLOAD_SPEED_LIMIT_KBPS: ${config.DOWNLOAD_SPEED_LIMIT_KBPS}. Must be at least 1 KB/s`);
  }
  
  if (config.DOWNLOAD_SPEED_LIMIT_MBPS < 1) {
    throw new Error(`Invalid DOWNLOAD_SPEED_LIMIT_MBPS: ${config.DOWNLOAD_SPEED_LIMIT_MBPS}. Must be at least 1 MB/s`);
  }

  if (config.LOG_RETENTION_DAYS < 1) {
    throw new Error(`Invalid LOG_RETENTION_DAYS: ${config.LOG_RETENTION_DAYS}. Must be at least 1 day`);
  }
}

// Log configuration (only if logging is enabled)
export function logConfig(): void {
  if (!config.ENABLE_LOGGING) return;
  
  console.log('📋 Configuration loaded:');
  console.log(`   Server Port: ${config.PORT}`);
  console.log(`   Data Directory: ${getDataDir()}`);
  console.log(`   Rate Limit: ${config.RATE_LIMIT_MAX_REQUESTS} requests per ${config.RATE_LIMIT_WINDOW_MS / 1000}s per IP`);
  console.log(`   CORS Enabled: ${config.ENABLE_CORS}`);
  console.log(`   Helmet Enabled: ${config.ENABLE_HELMET}`);
  console.log(`   Download Speed Limit: ${config.ENABLE_SPEED_LIMIT ? `${config.DOWNLOAD_SPEED_LIMIT_MBPS} MB/s` : 'Disabled'}`);
  console.log(`   File Logging: ${config.ENABLE_FILE_LOGGING ? 'Enabled' : 'Disabled'}`);
  console.log(`   Log Directory: ${getLogDir()}`);
  console.log(`   Log Retention: ${config.LOG_RETENTION_DAYS} days`);
  console.log('');
} 