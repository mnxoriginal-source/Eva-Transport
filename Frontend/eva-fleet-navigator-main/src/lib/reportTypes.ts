import { REPORT_TYPES, type ReportType } from "@/lib/types";

/** Report types each role may submit (mirrors the server rules). */
export function allowedTypes(role: string | undefined): ReportType[] {
  switch (role) {
    case "worker": return ["EmployeeRequest", "Incident", "Operational"];
    case "bus-driver": return ["BusMaintenance", "VehicleBreakdown", "Accident", "Incident", "Operational"];
    case "truck-driver": return ["TruckMaintenance", "VehicleBreakdown", "Accident", "Incident", "Operational"];
    default: return REPORT_TYPES;
  }
}
