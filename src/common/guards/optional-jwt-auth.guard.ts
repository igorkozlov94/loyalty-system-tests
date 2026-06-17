import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy';

/** Как JwtAuthGuard, но не требует токена — просто оставляет request.user пустым. */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = JwtPayload>(
    _err: unknown,
    user: TUser | false,
  ): TUser | null {
    return user || null;
  }
}
