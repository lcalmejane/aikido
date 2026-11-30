import { isExpired } from './expiry.js';

export interface Session {
  id: string;
  expiresAt: number;
}

export class SessionValidator {
  validate(session: Session, now: number): boolean {
    return session.id.length > 0 && !isExpired(session.expiresAt, now);
  }
}
