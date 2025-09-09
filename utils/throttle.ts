import { Throttle } from 'stream-throttle';
import * as stream from 'stream';

export function createThrottledStream(stream: stream.Stream, speedLimitBPS: number): stream.Readable {
  return stream.pipe(new Throttle({ rate: speedLimitBPS }));
}
