// Barrel RBAC (HOI-98) — port phân quyền doltech, consume qua `@wakii/fe-shared/rbac`.
export {
  ECRoleEnum,
  type ECRoleEnum,
  EC_CS_ROLE,
  EC_CS_UNIVERSITY_ROLE,
  RoleEnum,
  type RoleEnum,
  getEcRoleEnumTextByKey,
  getRoleEnumTextByKey,
} from './role-enum.js';
export {
  getHighestPriorityRole,
  orderRolesByPriority,
  rolePriority,
} from './role-priority.js';
export {
  allAdminAppNames,
  type AdminAppName,
  existEditFullTestRouteMap,
  roleToPathMapByAppName,
} from './matrix.js';
export {
  type ProtectedRoute,
  type RouteAccessDecision,
  type RouteGuardConfig,
  findRolesCanAccessRoute,
  isMatch,
  reconcileActiveRole,
  resolveRouteAccess,
} from './guard.js';
