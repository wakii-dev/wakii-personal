// Port từ doltech libs/core/src/lib/roles/index.ts — thuần logic, không React/HOC.
import { RoleEnum } from './role-enum.js';

// doltech roles/index.ts lines 181-210 — 21 entry (đếm tay), verbatim.
export const rolePriority: Record<string, number> = {
  [RoleEnum.DATA_ENTRY_DICTIONARY]: 9003,
  [RoleEnum.MARKETER_DICTIONARY]: 9002,

  [RoleEnum.DATA_ENTRY_GRAMMAR]: 8900,
  [RoleEnum.MARKETER_GRAMMAR]: 8800,

  [RoleEnum.ONLINE_TESTS_INPUT]: 7900,
  [RoleEnum.MARKETER]: 7800,

  [RoleEnum.DATA_ENTRY_DOL_ENGLISH]: 6900,
  [RoleEnum.MARKETER_DOL_ENGLISH]: 6800,

  [RoleEnum.ONLINE_TESTS_CHINA_INPUT]: 5900,
  [RoleEnum.MARKETER_CHINA]: 5800,

  [RoleEnum.ONLINE_TESTS_GLOBAL_INPUT]: 4900,
  [RoleEnum.MARKETER_GLOBAL]: 4800,

  [RoleEnum.ORC_MANAGER]: 1000,
  [RoleEnum.CDCM]: 900,
  [RoleEnum.ENTRANCE_TEST_MANAGER]: 800,
  [RoleEnum.TA_TM]: 700,
  [RoleEnum.POLICE]: 600,
  [RoleEnum.EC_X_UEF]: 500,
  [RoleEnum.PROGRAM_DIRECTOR]: 400,
  [RoleEnum.REFERRAL_ADMIN]: 300,

  [RoleEnum.ENGINEER]: 1,
};

// doltech roles/index.ts lines 220-223 — sort từ thấp lên cao (highest last).
export const orderRolesByPriority = (userRoles: string[]): string[] => {
  return [...userRoles].sort((r1, r2) => (rolePriority[r2] ?? 0) - (rolePriority[r1] ?? 0));
};

// doltech roles/index.ts lines 225-232 — role có priority cao nhất trong userRoles.
export const getHighestPriorityRole = (userRoles: string[]): string => {
  const rolePriorityMap = Object.entries(rolePriority).reduce<Record<number, string>>(
    (prev, [role, priority]) => ({ ...prev, [priority]: role }),
    {}
  );
  return rolePriorityMap[Math.max(...userRoles.map((role) => rolePriority[role] ?? 0))];
};
