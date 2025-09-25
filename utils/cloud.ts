import { createCloudApiServer } from '../serverCore';
import { getServerMode } from '../serverCore';

// Explicitly set SERVER_MODE for cloud server (base website)
process.env.SERVER_MODE = 'CLOUD';

createCloudApiServer(getServerMode());
