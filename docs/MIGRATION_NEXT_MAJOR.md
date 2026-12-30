# Migration: next major version (planned, not released)

UI Kit is a generic component library. Some application-specific authentication and
bootstrap helpers are still exported for backward compatibility. They are **deprecated**
(`@deprecated` JSDoc, visible in editors) and are planned for removal in the next major
release. **Nothing has been removed yet**; current releases keep them working unchanged.

The removal itself requires a separately approved major release.

Version 2.0.0 changes the default animation player. See [Loading](components/COMMON.md#loading) for the opt-in player factory. The removals below are deferred beyond 2.0.0.

## Deprecated exports

| Export | Source | Replace with |
|---|---|---|
| `setupKeycloak`, `Keycloak*` types | `src/plugins/key-clock.ts` | The application's own Keycloak integration (Frontend-Base: `src/plugins/key-clock.ts`, `src/auth/service.ts`). |
| `AuthModeInitializer`, `KeycloakInitializer`, `JwtInitializer`, `InitializerModeInitializer` | `src/utils/appInitializer/` | The application's bootstrap (Frontend-Base: `src/app/bootstrap.ts`). |
| `AppBootstrap`, `bootstrapApp` and related types | `src/utils/appInitializer/AppBootstrap.ts` | Same as above. |
| `fetchWrapper`, `configureAuth`, `AuthConfig` | `src/utils/helpers/fetch-wrapper.ts` | The application's HTTP client (e.g. its own axios instance with interceptors). |

## Not deprecated

- `configureAxiosInstance` / `getAxiosInstance` (`src/services/axiosInstance.ts`): a generic
  injection point. It only stores the HTTP client the application provides (no auth logic) and is
  used by `CustomDataTableV2` as the default client when no `axiosInstance` prop is passed.
- Permission integration through `UiKitPlugin({ permissions: { evaluator } })`: the application
  supplies the evaluator; UI Kit never sees tokens, roles or policies.

## Also planned for the next major (decision needed)

- `Loading` default `animationLink: '/persian.json'` assumes the consumer serves that file. Consider
  making the animation opt-in (no default).

## Guard

`tests/quality/independence.spec.ts` fails if the generic tiers (`components`, `composables`,
`platform`, `directives`, `validators`) import these modules, and checks the deprecation tags.

### Internal route helper

The legacy features barrel still references useRouteGuard. Its canAccessRoute compatibility stub always returns true and is deprecated. It does not evaluate permissions. Do not rely on it for access checks. The host router owns access decisions and the package root does not export the helper. No permission policy was added.

## Legacy initializer types

JwtConfig, JwtInitializer and AppBootstrap accept a user type shared by getUserInfo and both setters. Without one the user defaults to unknown. Keycloak callback types follow the installed adapter. The legacy plain option is forwarded for compatibility and is outside the installed adapter type. Keep authentication in the consuming app for new integrations.
