// MIT · DeepSeek Harness Team · src/core/ids.ts @ 8c32a9dc5d72c033816c6a8110b37f40cf94fba4
import { createHash } from 'node:crypto';
export function key(...values) {
    return createHash('sha256').update(JSON.stringify(values)).digest('hex').slice(0, 32);
}
