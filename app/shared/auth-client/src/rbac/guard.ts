// Port thuần engine từ doltech libs/core/src/lib/auth/withAuth.tsx — không React,
// không router: hàm trả về decision, consumer (HOC/shell) tự execute navigate.
// CHƯA port (consumer tự xử lý khi wire console/app thật):
// - plan-B/C cross-app resolve + redirect different-app (doltech roles/index.ts lines 129-156,
//   211-215, 229-259: build URL absolute sang app khác + window.location.href) — matrix.ts
//   chỉ giữ role→path thuần data.
// - redirect default app-root '/' khi asPath === '/' (lines 261-266) và defaultAppUrl
//   plan-C '/404' navigation (lines 150-155, 268-271).
import { roleToPathMapByAppName } from './matrix.js';
import { getHighestPriorityRole, orderRolesByPriority } from './role-priority.js';

// doltech withAuth.tsx lines 86-95
export interface ProtectedRoute {
  urlPaths: string[];
  roles: string[];
}

export interface RouteGuardConfig {
  publicRoutes: string[];
  protectedRoutes: ProtectedRoute[];
}

export type RouteAccessDecision =
  | { decision: 'allow' }
  | { decision: 'forbidden' }
  | { decision: 'switch-role'; activeRole: string }
  | { decision: 'not-found' };

// Glob match semantics khớp doltech node_modules/matcher/index.js (makeRegexp + isMatch):
// - caseSensitive default FALSE → regex flag 'i'
// - '*' và '**' → '[\s\S]*' (không phân biệt), ký tự regex khác được escape, full match
// - pattern prefix '!' = negation (regexp.negated trong matcher): match → loại, không match → lấy
// Pattern shape thực tế trong doltech (apps/online-test-v2/pages/_app.tsx lines 62-163):
// '*/admin-china/*', '*/admin/dictionary-management*', '*admin/ielts*'.
export const isMatch = (url: string, pattern: string): boolean => {
  if (pattern.startsWith('!')) return !isMatch(url, pattern.slice(1));
  const source = pattern
    .replace(/[|\\{}()[\]^$+?$.]/g, '\\$&')
    .replace(/\*+/g, '[\\s\\S]*');
  return new RegExp(`^${source}$`, 'i').test(url);
};

// doltech withAuth.tsx lines 101-111
export const findRolesCanAccessRoute = (
  protectedRoutes: ProtectedRoute[],
  pathName: string
): string[] => {
  let roles: string[] = [];
  protectedRoutes.forEach((routes) => {
    const isRouteMatch = routes.urlPaths.some((pattern) => isMatch(pathName, pattern));
    if (isRouteMatch) {
      roles = roles.concat(routes.roles);
    }
  });
  return roles;
};

/**
 * Mirror useMatchProtectedRoutesHandler + nhánh public của withAuth (lines 288-321):
 * - public route → allow mọi role (line 289-293)
 * - user không role nào → forbidden (comment Case 3 lines 40-42: /403)
 * - route không khớp protected nào → doltech để Router tự chạy (currentUrlMatchProtectedRoutes
 *   false → chỉ đi handleAuthorizedRoute) → allow
 * - route khớp mà activeRole nằm trong roles-của-route → allow nếu user còn ít nhất 1 role
 *   route cho phép (lines 131-141), không → not-found (/404)
 * - activeRole không thuộc → CONFIG-ORDER shortcut: roles[0] của route thắng bất kể priority —
 *   storedRolesByPriority có roles[0] → switch roles[0] (lines 143-149); userRoles có roles[0]
 *   → switch roles[0] (lines 151-157)
 * - vẫn không khớp → fallback theo thứ tự ưu tiên (lines 159-168): nguồn là
 *   storedRolesByPriority (localStorage USER_ROLES_BY_PRIORITY, highest-first) nếu truyền vào,
 *   không truyền thì dùng userRoles (chọn có chủ ý — doltech lấy stored; consumer không có
 *   storage layer trong module thuần này nên chọn fallback userRoles — document tại đây)
 * - không role nào khớp → not-found (/404)
 */
export const resolveRouteAccess = ({
  pathname,
  userRoles,
  activeRole,
  config,
  storedRolesByPriority,
}: {
  pathname: string;
  userRoles: string[];
  activeRole?: string;
  config: RouteGuardConfig;
  /** doltech localStorage USER_ROLES_BY_PRIORITY — output orderRolesByPriority (highest-first). */
  storedRolesByPriority?: string[];
}): RouteAccessDecision => {
  if (config.publicRoutes.some((url) => isMatch(pathname, url))) {
    return { decision: 'allow' };
  }
  if (userRoles.length === 0) {
    return { decision: 'forbidden' };
  }

  const rolesCanAccess = findRolesCanAccessRoute(config.protectedRoutes, pathname);
  if (rolesCanAccess.length === 0) {
    return { decision: 'allow' };
  }

  if (rolesCanAccess.includes(activeRole ?? '')) {
    const userAbleToAccess = rolesCanAccess.some((role) => userRoles.includes(role));
    return userAbleToAccess ? { decision: 'allow' } : { decision: 'not-found' };
  }

  // doltech lines 143-149 (stored) + 151-157 (userInfo): config-order roles[0] thắng priority.
  const firstRouteRole = rolesCanAccess[0];
  if (
    (storedRolesByPriority !== undefined && storedRolesByPriority.includes(firstRouteRole)) ||
    userRoles.includes(firstRouteRole)
  ) {
    return { decision: 'switch-role', activeRole: firstRouteRole };
  }
  // doltech lines 159-168: fallback theo priority từ storedRolesByPriority (hoặc userRoles).
  const prioritySource = storedRolesByPriority ?? userRoles;
  const priorityRole = prioritySource.find((role) => rolesCanAccess.includes(role));
  if (!priorityRole) {
    return { decision: 'not-found' };
  }
  return { decision: 'switch-role', activeRole: priorityRole };
};

/**
 * Port nhánh revoke của useAuthorizedRouteHandler (withAuth.tsx lines 220-228):
 * roles hiện tại khác stored → activeRole mới = highest priority của roles hiện tại.
 * Trả undefined khi user không còn role hợp lệ nào.
 *
 * LƯU Ý khi wire console/app: doltech dùng allowedRoles PER-APP (roles/index.ts:123 —
 * Object.keys(roleToPathMapByAppName[appName])), KHÔNG phải union toàn matrix như default ở
 * đây. Consumer BẮT BUỘC truyền allowedRoles = allAdminAppNames[appName] tương ứng khi có
 * app context; default union chỉ để module đứng độc lập (standalone, không biết app hiện tại).
 */
export const reconcileActiveRole = (
  userRoles: string[],
  allowedRoles?: readonly string[]
): string | undefined => {
  const allowed =
    allowedRoles ??
    Object.values(roleToPathMapByAppName)
      .flatMap((map) => Object.keys(map))
      .filter((role, index, arr) => arr.indexOf(role) === index);
  const validRoles = orderRolesByPriority(userRoles.filter((role) => allowed.includes(role)));
  return validRoles.length > 0 ? getHighestPriorityRole(validRoles) : undefined;
};
