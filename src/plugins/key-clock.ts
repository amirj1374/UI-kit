import { reportError, reportInfo } from '@/utils/diagnostics';
/**
 * Keycloak Plugin Configuration
 *
 * Generic Keycloak authentication plugin for Vue 3 application
 * This plugin can be configured by consuming applications
 */

import type { App } from 'vue';
import VueKeycloakJs, { type VueKeycloakOptions } from '@dsb-norge/vue-keycloak-js';

export interface KeycloakConfig {
  realm: string;
  url: string;
  clientId: string;
}

export interface KeycloakInitOptions {
  flow?: 'standard' | 'implicit' | 'hybrid';
  checkLoginIframe?: boolean;
  onLoad?: 'login-required' | 'check-sso';
  pkceMethod?: 'S256' | 'plain';
  enableLogging?: boolean;
}

export interface KeycloakLogoutOptions {
  redirectUri?: string;
}

type KeycloakClient = Parameters<NonNullable<VueKeycloakOptions['onReady']>>[0];
export interface KeycloakCallbacks {
  onAuthLogout?: () => void;
  onReady?: (keycloakInstance: KeycloakClient) => void;
  onInitError?: (error: unknown) => void;
  onAuthSuccess?: () => void;
  onAuthError?: (error: unknown) => void;
}

export interface KeycloakPluginOptions {
  config: KeycloakConfig;
  init?: KeycloakInitOptions;
  logout?: KeycloakLogoutOptions;
  callbacks?: KeycloakCallbacks;
  exposeGlobally?: boolean; // Whether to expose Keycloak instance on window.$keycloak
}

/**
 * Setup Keycloak plugin for Vue 3 application
 *
 * @param app - Vue application instance
 * @param options - Keycloak configuration options
 * @returns Vue app with Keycloak plugin installed
 *
 * @example
 * ```ts
 * import { createApp } from 'vue'
 * import { setupKeycloak } from '@amirjalili1374/ui-kit'
 *
 * const app = createApp(App)
 *
 * setupKeycloak(app, {
 *   config: {
 *     realm: 'my-realm',
 *     url: 'https://keycloak.example.com',
 *     clientId: 'my-client'
 *   },
 *   init: {
 *     onLoad: 'login-required',
 *     pkceMethod: 'S256'
 *   },
 *   callbacks: {
 *     onReady: (keycloak) => {
 *       console.log('Keycloak ready')
 *     }
 *   }
 * })
 * ```
 */
/**
 * @deprecated `setupKeycloak` is application-specific (authentication/bootstrap) and will be
 * removed from UI Kit in the next major version. Implement it in the consuming
 * application. See docs/MIGRATION_NEXT_MAJOR.md.
 */
export function setupKeycloak(app: App, options: KeycloakPluginOptions) {
  const {
    config,
    init = {
      flow: 'standard',
      checkLoginIframe: false,
      onLoad: 'login-required',
      pkceMethod: 'S256'
    },
    logout = {
      redirectUri: window.location.origin
    },
    callbacks = {},
    exposeGlobally = true
  } = options;

  const pluginOptions: KeycloakCallbacks & Pick<KeycloakPluginOptions, 'config' | 'init' | 'logout'> = {
    config,
    init,
    logout,
    onAuthLogout:
      callbacks.onAuthLogout ||
      (() => {
        if (init.enableLogging) {
          reportInfo('User logged out from Keycloak');
        }
      }),
    onReady: (keycloakInstance: KeycloakClient) => {
      // Expose Keycloak instance globally if requested
      if (exposeGlobally) {
        (window as Window & { $keycloak?: KeycloakClient }).$keycloak = keycloakInstance;
        if (init.enableLogging) {
          reportInfo('Keycloak ready, instance exposed globally');
        }
      }
      // Call user-provided callback
      callbacks.onReady?.(keycloakInstance);
    },
    onInitError: (error: unknown) => {
      if (init.enableLogging !== false) {
        reportError('Keycloak initialization error:', error);
      }
      callbacks.onInitError?.(error);
    }
  };

  // Add optional callbacks if provided
  if (callbacks.onAuthSuccess) {
    pluginOptions.onAuthSuccess = callbacks.onAuthSuccess;
  }
  if (callbacks.onAuthError) {
    pluginOptions.onAuthError = callbacks.onAuthError;
  }

  // The legacy API also accepts 'plain'. Keep forwarding the original options unchanged.
  return app.use(VueKeycloakJs, pluginOptions as VueKeycloakOptions);
}
