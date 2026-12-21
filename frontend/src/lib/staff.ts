// Shared types/helpers for the staff API (GET/POST /api/v1/staff).

/** One staff row as returned by the API. */
export interface ApiStaff {
  id: string;
  name: string;
  employeeCode: string;
  countryCode: string;
  phone: string;
  email: string | null;
  gender: string;
  dob: string | null;
  joiningDate: string;
  isActive: boolean;
  staffType: string;
  role: string;
  permissions: string[];
  shift: string | null;
  workingDays: string[];
  commission: number;
  productCommission: number;
  salesTarget: number;
  targetBonus: number;
  photoUrl: string | null;
  services: Array<{ id: number; name: string }>;
}

/** Next free STF-xxx code based on the highest numeric suffix in use. */
export function nextEmployeeCode(list: ApiStaff[]): string {
  const max = list.reduce((highest, member) => {
    const digits = Number(member.employeeCode.replace(/\D/g, ""));
    return Number.isFinite(digits) ? Math.max(highest, digits) : highest;
  }, 0);
  return `STF-${String(max + 1).padStart(3, "0")}`;
}