import { createCloudApiServer, getServerMode } from '../serverCore';

// Explicitly set SERVER_MODE for API server
process.env.SERVER_MODE = 'API';

createCloudApiServer(getServerMode());
