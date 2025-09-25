import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config();

// Service-specific Configuration Interface
export interface ServiceConfig {
  PORT: number;
  RATE_LIMIT_WINDOW_MS: number;
  RATE_LIMIT_MAX_REQUESTS: number;
  ENABLE_SPEED_LIMIT: boolean;
  DOWNLOAD_SPEED_LIMIT_MBPS: number;
}

// Main Configuration Interface
export interface Config {
  // Shared Configuration
  DATA_DIR: string;
  LOG_DIR: string;

  // Security Configuration
  ENABLE_CORS: boolean;
  ENABLE_HELMET: boolean;
  
  // Logging Configuration
  ENABLE_LOGGING: boolean;
  ENABLE_FILE_LOGGING: boolean;
  LOG_LEVEL: string;
  LOG_RETENTION_DAYS: number;

  // Service Configurations
  CLOUD: ServiceConfig;
  API: ServiceConfig;
}

// Default configuration
const defaultConfig: Config = {
  // Shared Configuration
  DATA_DIR: './data',
  LOG_DIR: './logs',

  // Security Configuration
  ENABLE_CORS: true,
  ENABLE_HELMET: true,
  
  // Logging Configuration
  ENABLE_LOGGING: true,
  ENABLE_FILE_LOGGING: true,
  LOG_LEVEL: 'info',
  LOG_RETENTION_DAYS: 30,

  // Service Configurations
  CLOUD: {
    PORT: 3000,
    RATE_LIMIT_WINDOW_MS: 60 * 1000, // 1 minute
    RATE_LIMIT_MAX_REQUESTS: 2048,
    ENABLE_SPEED_LIMIT: true,
    DOWNLOAD_SPEED_LIMIT_MBPS: 10
  },
  API: {
    PORT: 3001,
    RATE_LIMIT_WINDOW_MS: 30 * 1000, // 30 seconds
    RATE_LIMIT_MAX_REQUESTS: 1024,
    ENABLE_SPEED_LIMIT: true,
    DOWNLOAD_SPEED_LIMIT_MBPS: 5
  }
};

// Load configuration from environment variables with validation
function parseIntWithDefault(value: string | undefined, defaultValue: number): number {
  if (!value) return defaultValue;
  const parsed = parseInt(value);
  return isNaN(parsed) ? defaultValue : parsed;
}

// Create configuration from environment variables
export const config: Config = {
  // Shared Configuration
  DATA_DIR: process.env.DATA_DIR || defaultConfig.DATA_DIR,
  LOG_DIR: process.env.LOG_DIR || defaultConfig.LOG_DIR,

  // Security Configuration
  ENABLE_CORS: process.env.ENABLE_CORS !== 'false',
  ENABLE_HELMET: process.env.ENABLE_HELMET !== 'false',
  
  // Logging Configuration
  ENABLE_LOGGING: process.env.ENABLE_LOGGING !== 'false',
  ENABLE_FILE_LOGGING: process.env.ENABLE_FILE_LOGGING !== 'false',
  LOG_LEVEL: process.env.LOG_LEVEL || defaultConfig.LOG_LEVEL,
  LOG_RETENTION_DAYS: parseIntWithDefault(process.env.LOG_RETENTION_DAYS, defaultConfig.LOG_RETENTION_DAYS),

  // CLOUD Service Configuration
  CLOUD: {
    PORT: parseIntWithDefault(process.env.CLOUD_PORT, defaultConfig.CLOUD.PORT),
    RATE_LIMIT_WINDOW_MS: parseIntWithDefault(process.env.CLOUD_RATE_LIMIT_WINDOW_MS, defaultConfig.CLOUD.RATE_LIMIT_WINDOW_MS),
    RATE_LIMIT_MAX_REQUESTS: parseIntWithDefault(process.env.CLOUD_RATE_LIMIT_MAX_REQUESTS, defaultConfig.CLOUD.RATE_LIMIT_MAX_REQUESTS),
    ENABLE_SPEED_LIMIT: process.env.CLOUD_ENABLE_SPEED_LIMIT !== 'false',
    DOWNLOAD_SPEED_LIMIT_MBPS: parseIntWithDefault(process.env.CLOUD_DOWNLOAD_SPEED_LIMIT_MBPS, defaultConfig.CLOUD.DOWNLOAD_SPEED_LIMIT_MBPS)
  },

  // API Service Configuration
  API: {
    PORT: parseIntWithDefault(process.env.API_PORT, defaultConfig.API.PORT),
    RATE_LIMIT_WINDOW_MS: parseIntWithDefault(process.env.API_RATE_LIMIT_WINDOW_MS, defaultConfig.API.RATE_LIMIT_WINDOW_MS),
    RATE_LIMIT_MAX_REQUESTS: parseIntWithDefault(process.env.API_RATE_LIMIT_MAX_REQUESTS, defaultConfig.API.RATE_LIMIT_MAX_REQUESTS),
    ENABLE_SPEED_LIMIT: process.env.API_ENABLE_SPEED_LIMIT !== 'false',
    DOWNLOAD_SPEED_LIMIT_MBPS: parseIntWithDefault(process.env.API_DOWNLOAD_SPEED_LIMIT_MBPS, defaultConfig.API.DOWNLOAD_SPEED_LIMIT_MBPS)
  }
};

// Helper function to get absolute data directory path
export function getDataDir(): string {
  return path.resolve(config.DATA_DIR);
}

// Helper function to get absolute log directory path
export function getLogDir(): string {
  return path.resolve(config.LOG_DIR);
}

// Helper function to get download speed limit in bytes per second for a service
export function getDownloadSpeedLimitBPS(serviceType: 'CLOUD' | 'API'): number {
  const serviceConfig = serviceType === 'CLOUD' ? config.CLOUD : config.API;
  if (!serviceConfig.ENABLE_SPEED_LIMIT) return 0; // No limit
  return serviceConfig.DOWNLOAD_SPEED_LIMIT_MBPS * 1024 * 1024; // Convert MB/s to bytes/s
}

// Helper function to validate service configuration
function validateServiceConfig(serviceType: 'CLOUD' | 'API', serviceConfig: ServiceConfig): void {
  if (serviceConfig.PORT < 1 || serviceConfig.PORT > 65535) {
    throw new Error(`Invalid ${serviceType} PORT: ${serviceConfig.PORT}. Must be between 1 and 65535`);
  }
  
  if (serviceConfig.RATE_LIMIT_WINDOW_MS < 1000) {
    throw new Error(`Invalid ${serviceType} RATE_LIMIT_WINDOW_MS: ${serviceConfig.RATE_LIMIT_WINDOW_MS}. Must be at least 1000ms`);
  }
  
  if (serviceConfig.RATE_LIMIT_MAX_REQUESTS < 1) {
    throw new Error(`Invalid ${serviceType} RATE_LIMIT_MAX_REQUESTS: ${serviceConfig.RATE_LIMIT_MAX_REQUESTS}. Must be at least 1`);
  }
  
  if (serviceConfig.ENABLE_SPEED_LIMIT && serviceConfig.DOWNLOAD_SPEED_LIMIT_MBPS < 1) {
    throw new Error(`Invalid ${serviceType} DOWNLOAD_SPEED_LIMIT_MBPS: ${serviceConfig.DOWNLOAD_SPEED_LIMIT_MBPS}. Must be at least 1 MB/s when speed limit is enabled`);
  }
}

// Helper function to validate configuration
export function validateConfig(): void {
  // Validate CLOUD config
  validateServiceConfig('CLOUD', config.CLOUD);

  // Validate API config
  validateServiceConfig('API', config.API);

  // Validate shared configuration
  if (!config.DATA_DIR) {
    throw new Error('DATA_DIR must be specified');
  }

  if (!config.LOG_DIR) {
    throw new Error('LOG_DIR must be specified');
  }

  // Ensure data and log directories exist
  try {
    if (!path.isAbsolute(config.DATA_DIR)) {
      config.DATA_DIR = path.resolve(config.DATA_DIR);
    }
    if (!path.isAbsolute(config.LOG_DIR)) {
      config.LOG_DIR = path.resolve(config.LOG_DIR);
    }
  } catch (error) {
    throw new Error('Invalid directory path specified: ' + (error as Error).message);
  }

  // Validate logging configuration
  if (config.ENABLE_LOGGING && config.ENABLE_FILE_LOGGING) {
    if (!['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'].includes(config.LOG_LEVEL.toLowerCase())) {
      throw new Error(`Invalid LOG_LEVEL: ${config.LOG_LEVEL}. Must be one of: error, warn, info, http, verbose, debug, silly`);
    }

    if (config.LOG_RETENTION_DAYS < 1) {
      throw new Error(`Invalid LOG_RETENTION_DAYS: ${config.LOG_RETENTION_DAYS}. Must be at least 1 day`);
    }
  }
}

// Log configuration (only if logging is enabled)
export function logConfig(): void {
  if (!config.ENABLE_LOGGING) return;
  
  console.log('📋 Configuration loaded:');
  const mode = (process.env.SERVER_MODE || 'CLOUD').toUpperCase();
  const serviceConfig = mode === 'CLOUD' ? config.CLOUD : config.API;
  
  console.log(`   Server Port: ${serviceConfig.PORT}`);
  console.log(`   Data Directory: ${getDataDir()}`);
  console.log(`   Rate Limit: ${serviceConfig.RATE_LIMIT_MAX_REQUESTS} requests per ${serviceConfig.RATE_LIMIT_WINDOW_MS / 1000}s per IP`);
  console.log(`   CORS Enabled: ${config.ENABLE_CORS}`);
  console.log(`   Helmet Enabled: ${config.ENABLE_HELMET}`);
  console.log(`   Download Speed Limit: ${serviceConfig.ENABLE_SPEED_LIMIT ? `${serviceConfig.DOWNLOAD_SPEED_LIMIT_MBPS} MB/s` : 'Disabled'}`);
  console.log(`   File Logging: ${config.ENABLE_FILE_LOGGING ? 'Enabled' : 'Disabled'}`);
  console.log(`   Log Directory: ${getLogDir()}`);
  console.log(`   Log Retention: ${config.LOG_RETENTION_DAYS} days`);
  console.log('');
} 