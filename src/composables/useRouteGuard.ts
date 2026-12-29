import { usePermissionsStore } from '@/stores/permissions';
import { useRouter, useRoute } from 'vue-router';

export function useRouteGuard() {
  const permissionsStore = usePermissionsStore();
  const router = useRouter();
  const route = useRoute();

  /** @deprecated Compatibility stub only. Use the host router guard for access decisions. */
  const canAccessRoute: (routePath: string) => boolean = () => true;

  // Navigation only. Permission checks belong to the host router guard.
  const navigateWithPermission = (routePath: string) => {
    router.push(routePath);
  };

  // Check permission and redirect if not authorized
  const requirePermission = (permissionKey?: string, redirectTo: string = '/error/403') => {
    const key = permissionKey ?? (route.meta?.permission as string | undefined);
    if (!key) return true;
    if (!permissionsStore.hasMenuPermission(key)) {
      router.push(redirectTo);
      return false;
    }
    return true;
  };

  return {
    canAccessRoute,
    navigateWithPermission,
    requirePermission
  };
}
