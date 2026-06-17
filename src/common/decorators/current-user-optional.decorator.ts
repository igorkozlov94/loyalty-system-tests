import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { JwtPayload } from '../../auth/strategies/jwt.strategy';

export const CurrentUserOptional = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload | null => {
    const request = ctx
      .switchToHttp()
      .getRequest<{ user: JwtPayload | null }>();
    return request.user ?? null;
  },
);
