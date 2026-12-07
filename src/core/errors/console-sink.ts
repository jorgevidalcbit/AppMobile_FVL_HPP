/**
 * Development-only destination for the safe logger. Release builds write
 * nothing until the observability destination is decided (see the
 * infrastructure decisions); the allow-list keeps lines free of data anyway.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { LogSink } from './safe-log';

export const consoleSink: LogSink = (line) => {
  if (__DEV__) {
    console.warn(line);
  }
};
