import { reportWarning } from '@/utils/diagnostics';
/**
 * JWT authentication mode initializer
 */

import type { AxiosInstance } from 'axios';
import { AuthModeInitializer, type AuthMode, type AuthModeConfig } from './AuthModeInitializer';

export interface JwtConfig<TUser = unknown> extends AuthModeConfig {
  mode: 'jwt';
  getUserInfo: () => Promise<{ data?: TUser }>;
  setUser: (user: TUser) => void;
  setUserInStorage?: (user: TUser) => void;
  axiosInstance?: AxiosInstance;
}

/**
 * @deprecated `JwtInitializer` is application-specific (authentication/bootstrap) and will be
 * removed from UI Kit in the next major version. Implement it in the consuming
 * application. See docs/MIGRATION_NEXT_MAJOR.md.
 */
export class JwtInitializer<TUser = unknown> extends AuthModeInitializer {
  constructor(config: JwtConfig<TUser>) {
    super(config);
  }

  protected get jwtConfig(): JwtConfig<TUser> {
    return this.config as JwtConfig<TUser>;
  }

  getMode(): AuthMode {
    return 'jwt';
  }

  async initialize(): Promise<void> {
    try {
      const response = await this.jwtConfig.getUserInfo();

      if (response?.data) {
        this.jwtConfig.setUser(response.data);

        if (this.jwtConfig.setUserInStorage) {
          this.jwtConfig.setUserInStorage(response.data);
        }

        this.handleSuccess();
      } else {
        throw new Error('No user data received from getUserInfo');
      }
    } catch (error: unknown) {
      const response = error && typeof error === 'object' && 'response' in error ? error.response : undefined;
      // Don't throw on 401 errors (user not authenticated yet)
      if (response && typeof response === 'object' && 'status' in response && response.status === 401) {
        this.handleSuccess();
        return;
      }

      // Log other errors but don't fail initialization
      reportWarning('⚠️ getUserInfo API call failed:', error instanceof Error ? error.message : error);

      this.handleError(error);
      // Don't throw - allow app to continue
    }
  }
}
