// rbac.test.ts — HOI-98: port RBAC roles/auth-v2 từ doltech.
// Số đếm trong "Matrix-count" là ĐẾM TAY từ source doltech (ghi số dòng từng khối).
import { describe, expect, it } from 'vitest';
import {
  ECRoleEnum,
  EC_CS_ROLE,
  EC_CS_UNIVERSITY_ROLE,
  RoleEnum,
  allAdminAppNames,
  existEditFullTestRouteMap,
  findRolesCanAccessRoute,
  getEcRoleEnumTextByKey,
  getHighestPriorityRole,
  getRoleEnumTextByKey,
  isMatch,
  orderRolesByPriority,
  reconcileActiveRole,
  resolveRouteAccess,
  rolePriority,
  roleToPathMapByAppName,
  type RouteGuardConfig,
} from './index.js';

const R = RoleEnum;
const roleKeys = Object.keys(RoleEnum) as (keyof typeof RoleEnum)[];

/** Guard config tổng hợp từ matrix: mỗi path (gộp role trùng path) thành 1 protected route exact. */
function matrixConfig(): RouteGuardConfig {
  const byPath = new Map<string, string[]>();
  for (const [role, path] of Object.values(roleToPathMapByAppName).flatMap(Object.entries)) {
    byPath.set(path, [...(byPath.get(path) ?? []), role]);
  }
  return {
    publicRoutes: ['/login', '/callback', '/forbidden'],
    protectedRoutes: [...byPath].map(([path, roles]) => ({ urlPaths: [path], roles })),
  };
}

describe('HOI-98 matrix-count (đếm tay từ source doltech)', () => {
  it('RoleEnum đúng 26 keys (doltech RoleEnum.ts lines 28-57, đếm tay 26 dòng key)', () => {
    expect(roleKeys).toHaveLength(26);
    // verbatim spot keys
    expect(RoleEnum.ENGINEER).toBe('ENGINEER');
    expect(RoleEnum.TA_TM).toBe('TA_TM');
    expect(RoleEnum.EC_X_UEF).toBe('EC_X_UEF');
    expect(RoleEnum.SALE_ADMIN).toBe('SALE_ADMIN');
  });

  it('rolePriority đúng 21 entry (doltech roles/index.ts lines 181-210)', () => {
    expect(Object.keys(rolePriority)).toHaveLength(21);
    expect(rolePriority[R.DATA_ENTRY_DICTIONARY]).toBe(9003);
    expect(rolePriority[R.ENGINEER]).toBe(1);
  });

  it('allAdminAppNames đúng 11 app (doltech roles/index.ts lines 46-58)', () => {
    expect(allAdminAppNames).toHaveLength(11);
    expect(allAdminAppNames).toContain('referral-admin');
  });

  it('roleToPathMapByAppName đủ 13 app key (doltech roles/index.ts lines 60-122)', () => {
    expect(Object.keys(roleToPathMapByAppName)).toHaveLength(13);
  });

  it('spot-check ≥5 path khớp routing config doltech (resolve từ constant → literal)', () => {
    // routing.config.ts:125 → onlineTest.ONLINE_TESTS_INPUT
    expect(roleToPathMapByAppName.onlineTest[R.ONLINE_TESTS_INPUT]).toBe(
      '/admin/reading-test-sections'
    );
    // china-routing.config.ts:32 → onlineTest.MARKETER_CHINA
    expect(roleToPathMapByAppName.onlineTest[R.MARKETER_CHINA]).toBe(
      '/admin-china/ielts/reading-practice-landing'
    );
    // routing.config.ts:1036 (entranceTestMarked.ADMIN_WTF_TEST) → entranceTest.TA_TM
    expect(roleToPathMapByAppName.entranceTest[R.TA_TM]).toBe('/test-marker/waiting-for-mark');
    // lms-eccs.routing.ts:2 → lms-eccs.CS
    expect(roleToPathMapByAppName['lms-eccs'][R.CS]).toBe('/admin');
    // referral-admin.routing.ts:3 → referral-admin.REFERRAL_ADMIN
    expect(roleToPathMapByAppName['referral-admin'][R.REFERRAL_ADMIN]).toBe(
      '/program/program-management'
    );
    // lms-teacher-routing.config.ts:3 → lms-teacher.TEACHER
    expect(roleToPathMapByAppName['lms-teacher'][R.TEACHER]).toBe('/home');
  });

  it('existEditFullTestRouteMap đúng 19 entry (doltech roles/index.ts lines 158-179)', () => {
    expect(Object.keys(existEditFullTestRouteMap)).toHaveLength(19);
    expect(existEditFullTestRouteMap[R.ONLINE_TESTS_INPUT]).toBe('/admin/tests'); // routing.config.ts:310
    expect(existEditFullTestRouteMap[R.POLICE]).toBe('/police/session-check'); // lms-course-management.routing.url.ts:619
  });

  it('EC_CS const + display helpers (doltech RoleEnum.ts lines 61-82)', () => {
    expect(EC_CS_UNIVERSITY_ROLE).toEqual([R.EC_X_UEF]);
    expect(EC_CS_ROLE).toEqual([R.ENTRANCE_TEST_MANAGER, R.EC_X_UEF]);
    expect(Object.keys(ECRoleEnum)).toEqual(['ENTRANCE_TEST_MANAGER', 'EC_X_UEF']);
    expect(getRoleEnumTextByKey('POLICE')).toBe('Police');
    expect(getRoleEnumTextByKey('REFERRAL_ADMIN')).toBe('REFERRAL_ADMIN'); // không có display → key
    expect(getEcRoleEnumTextByKey('EC_X_UEF')).toBe('UEF');
  });
});

describe('HOI-98 glob isMatch (semantics package matcher: * và ** đều → .*)', () => {
  it('pattern shape thực tế trong doltech _app.tsx', () => {
    expect(isMatch('/admin-china/reading-test-sections', '*/admin-china/*')).toBe(true);
    expect(isMatch('/admin/dictionary-management', '*/admin/dictionary-management*')).toBe(true);
    expect(isMatch('/admin/dictionary-management/en-to-vi', '*/admin/dictionary-management*')).toBe(
      true
    );
    expect(isMatch('/admin/ielts/marketer-full-test', '*admin/ielts*')).toBe(true);
    expect(isMatch('/login', '/login')).toBe(true);
  });

  it("'*' không phân biệt với '**' như matcher; match sai pattern → false", () => {
    expect(isMatch('/a/b/c', '**/b/**')).toBe(true);
    expect(isMatch('/admin/tests', '*/admin-china/*')).toBe(false);
    expect(isMatch('/admin', '*/admin/*')).toBe(false); // trailing slash là bắt buộc trong pattern
  });

  it('case-insensitive default (matcher caseSensitive:false) + negation prefix "!"', () => {
    expect(isMatch('/ADMIN/TESTS', '*/admin/tests*')).toBe(true);
    expect(isMatch('/admin-china/reading-test-sections', '!*/admin-china/*')).toBe(false);
    expect(isMatch('/admin/tests', '!*/admin-china/*')).toBe(true); // không khớp negated → lấy
  });
});

describe('HOI-98 guard MỖI role trong matrix (DoD 2): ≥1 allow + ≥1 deny', () => {
  const config = matrixConfig();
  const entries = Object.values(roleToPathMapByAppName).flatMap(Object.entries);
  const otherRoles = roleKeys.filter((k) => k in rolePriority);

  it('setup: mỗi (role,path) có đúng role của nó trong route roles', () => {
    for (const [role, path] of entries) {
      const roles = findRolesCanAccessRoute(config.protectedRoutes, path);
      expect(roles).toContain(role);
    }
  });

  it.each(entries)(
    '%s → allow đúng route, deny route khác quyền',
    (role, path) => {
      // allow: user có đúng role, activeRole khớp
      expect(resolveRouteAccess({ pathname: path, userRoles: [role], activeRole: role, config })).toEqual(
        { decision: 'allow' }
      );
      // deny: user chỉ có 1 role khác → không role nào khớp route → not-found
      const other = otherRoles.find((r) => r !== role);
      expect(
        resolveRouteAccess({ pathname: path, userRoles: [other], activeRole: other, config })
      ).toEqual({ decision: 'not-found' });
    }
  );
});

describe('HOI-98 flows (DoD 3)', () => {
  const config = matrixConfig();

  it('first-login user 2 role → highest priority role (9003 > 1000)', () => {
    expect(
      getHighestPriorityRole([R.ORC_MANAGER, R.DATA_ENTRY_DICTIONARY])
    ).toBe(R.DATA_ENTRY_DICTIONARY);
    expect(orderRolesByPriority([R.ORC_MANAGER, R.DATA_ENTRY_DICTIONARY])).toEqual([
      R.DATA_ENTRY_DICTIONARY,
      R.ORC_MANAGER,
    ]);
    // không có activeRole lưu → reconcile chọn highest
    expect(reconcileActiveRole([R.ORC_MANAGER, R.DATA_ENTRY_DICTIONARY])).toBe(
      R.DATA_ENTRY_DICTIONARY
    );
  });

  it('user không role nào → forbidden (doltech withAuth comment Case 3 → /403)', () => {
    expect(
      resolveRouteAccess({
        pathname: '/admin/tests',
        userRoles: [],
        activeRole: undefined,
        config,
      })
    ).toEqual({ decision: 'forbidden' });
  });

  it('public route → allow bất kể role', () => {
    for (const roles of [[], [R.MARKETER], [R.ENGINEER, R.POLICE]]) {
      expect(
        resolveRouteAccess({ pathname: '/login', userRoles: roles, activeRole: R.POLICE, config })
      ).toEqual({ decision: 'allow' });
    }
  });

  it('vào route đúng quyền của role khác → switch-role theo ưu tiên; thiếu hẳn → not-found', () => {
    // user Data Entry Từ Điển (active) + Marketer, vào route của Marketer → switch sang Marketer
    expect(
      resolveRouteAccess({
        pathname: '/admin/ielts/marketer-practice-test-passage',
        userRoles: [R.DATA_ENTRY_DICTIONARY, R.MARKETER],
        activeRole: R.DATA_ENTRY_DICTIONARY,
        config,
      })
    ).toEqual({ decision: 'switch-role', activeRole: R.MARKETER });
    // route đa role (như doltech online-test _app.tsx lines 101-106: ONLINE_TESTS_INPUT +
    // ORC_MANAGER cùng urlPaths '*/admin/reading-test-sections*'), activeRole thuộc route
    // nhưng đã bị revoke; user còn ORC_MANAGER của route → allow (withAuth lines 131-141)
    const multiRoleConfig: RouteGuardConfig = {
      publicRoutes: [],
      protectedRoutes: [
        { urlPaths: ['*/admin/reading-test-sections*'], roles: [R.ONLINE_TESTS_INPUT, R.ORC_MANAGER] },
      ],
    };
    expect(
      resolveRouteAccess({
        pathname: '/admin/reading-test-sections',
        userRoles: [R.ORC_MANAGER],
        activeRole: R.ONLINE_TESTS_INPUT, // không còn trong userRoles
        config: multiRoleConfig,
      })
    ).toEqual({ decision: 'allow' });
    // user không còn role nào của route → not-found (/404)
    expect(
      resolveRouteAccess({
        pathname: '/program/program-management',
        userRoles: [R.TEACHER],
        activeRole: R.REFERRAL_ADMIN,
        config,
      })
    ).toEqual({ decision: 'not-found' });
  });

  it('route đa role, user có đủ → switch sang roles[0] của route (không phải priority cao nhất) — doltech lines 143-157', () => {
    // roles[0]=ENGINEER (priority 1) đứng trước MARKETER (priority 7800) trong route:
    // doltech ưu tiên roles[0], không sort theo priority
    const orderFirstConfig: RouteGuardConfig = {
      publicRoutes: [],
      protectedRoutes: [{ urlPaths: ['/engineer-test'], roles: [R.ENGINEER, R.MARKETER] }],
    };
    expect(
      resolveRouteAccess({
        pathname: '/engineer-test',
        userRoles: [R.ENGINEER, R.MARKETER],
        activeRole: R.TEACHER,
        config: orderFirstConfig,
      })
    ).toEqual({ decision: 'switch-role', activeRole: R.ENGINEER });
    // user thiếu roles[0] → fallback priority cao nhất còn lại trong route
    expect(
      resolveRouteAccess({
        pathname: '/engineer-test',
        userRoles: [R.MARKETER],
        activeRole: R.TEACHER,
        config: orderFirstConfig,
      })
    ).toEqual({ decision: 'switch-role', activeRole: R.MARKETER });
  });

  it('role bị revoke (userRoles thiếu role đã lưu) → fallback theo priority', () => {
    // stored active = MARKETER (7800) nhưng admin vừa revoke; user còn DICT(9003)+ORC(1000)
    expect(reconcileActiveRole([R.DATA_ENTRY_DICTIONARY, R.ORC_MANAGER])).toBe(
      R.DATA_ENTRY_DICTIONARY
    );
    // revoke hết trên app đó → undefined (doltech: savePriorityRoles([]) + không navigate)
    expect(reconcileActiveRole([], [])).toBeUndefined();
  });

  it('route không nằm trong protected list → allow (doltech để Router tự chạy)', () => {
    expect(
      resolveRouteAccess({
        pathname: '/some-non-gated-page',
        userRoles: [R.MARKETER],
        activeRole: R.MARKETER,
        config,
      })
    ).toEqual({ decision: 'allow' });
  });

  it('multi-role route: config-order roles[0] thắng priority (withAuth lines 143-157)', () => {
    // route roles [MARKETER, ONLINE_TESTS_INPUT]; MARKETER 7800 < ONLINE_TESTS_INPUT 7900
    // nhưng doltech switch sang roles[0] theo CONFIG ORDER, không sort theo priority.
    const route: RouteGuardConfig = {
      publicRoutes: [],
      protectedRoutes: [
        { urlPaths: ['*/admin/ielts/*'], roles: [R.MARKETER, R.ONLINE_TESTS_INPUT] },
      ],
    };
    expect(
      resolveRouteAccess({
        pathname: '/admin/ielts/marketer-full-test',
        userRoles: [R.ONLINE_TESTS_INPUT, R.MARKETER], // user có cả 2
        activeRole: R.TEACHER,
        config: route,
      })
    ).toEqual({ decision: 'switch-role', activeRole: R.MARKETER }); // KHÔNG phải ONLINE_TESTS_INPUT

    // shortcut 2 (lines 151-157): user thiếu roles[0] nhưng có roles khác → switch roles[0] đó
    // qua shortcut userInfo; shortcut 1 (lines 143-149): storedRolesByPriority có roles[0] → switch
    expect(
      resolveRouteAccess({
        pathname: '/admin/ielts/marketer-full-test',
        userRoles: [R.ONLINE_TESTS_INPUT],
        activeRole: R.TEACHER,
        config: route,
      })
    ).toEqual({ decision: 'switch-role', activeRole: R.ONLINE_TESTS_INPUT });
    expect(
      resolveRouteAccess({
        pathname: '/admin/ielts/marketer-full-test',
        userRoles: [R.ONLINE_TESTS_INPUT],
        storedRolesByPriority: [R.MARKETER, R.ONLINE_TESTS_INPUT], // stale stored có roles[0]
        activeRole: R.TEACHER,
        config: route,
      })
    ).toEqual({ decision: 'switch-role', activeRole: R.MARKETER });

    // fallback (lines 159-168): cả user lẫn stored đều thiếu roles[0] → .find trên stored
    const route2: RouteGuardConfig = {
      publicRoutes: [],
      protectedRoutes: [
        { urlPaths: ['*/admin/tests*'], roles: [R.ONLINE_TESTS_INPUT, R.MARKETER] },
      ],
    };
    expect(
      resolveRouteAccess({
        pathname: '/admin/tests',
        userRoles: [R.MARKETER],
        storedRolesByPriority: [R.MARKETER, R.ORC_MANAGER],
        activeRole: R.TEACHER,
        config: route2,
      })
    ).toEqual({ decision: 'switch-role', activeRole: R.MARKETER });
    // không truyền stored → fallback theo userRoles
    expect(
      resolveRouteAccess({
        pathname: '/admin/tests',
        userRoles: [R.MARKETER],
        activeRole: R.TEACHER,
        config: route2,
      })
    ).toEqual({ decision: 'switch-role', activeRole: R.MARKETER });
    // không source nào khớp route roles → not-found
    expect(
      resolveRouteAccess({
        pathname: '/admin/tests',
        userRoles: [R.TEACHER],
        storedRolesByPriority: [R.TEACHER],
        activeRole: R.TEACHER,
        config: route2,
      })
    ).toEqual({ decision: 'not-found' });
  });
});
