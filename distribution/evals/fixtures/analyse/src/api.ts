import { isExpired } from './session';
export function handle(startedAt: number): number { return isExpired(startedAt) ? 401 : 200; }
