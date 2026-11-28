#!/usr/bin/env node
/**
 * Fills the DEVELOPMENT database (Eva_Transport_API_Dev) with test accounts and sample data, using the public API
 * exactly like the administrator would (no direct SQL, no fake data in the real database).
 *
 *   EVA_API=http://localhost:5099 EVA_SETUP_TOKEN=<Bootstrap:SetupToken of that API> node Backend/scripts/seed-dev-data.mjs
 *
 * Safety: it creates the first administrator only through /api/setup/admin, which works ONLY while the database has
 * no administrator. If an administrator exists and the dev admin below cannot sign in, the script stops without
 * writing anything – so it cannot add test data to the real database (which already has its own administrator).
 *
 * The non-admin accounts get a temporary password and must choose their own at first sign-in.
 * Re-running is safe: existing items are reused.
 */
const API = (process.env.EVA_API ?? "http://localhost:5099").replace(/\/+$/, "");
const SETUP_TOKEN = process.env.EVA_SETUP_TOKEN ?? "";

// Test credentials for the DEV database only (documented in SETUP_GUIDE.md).
export const DEV_ACCOUNTS = {
  admin: { email: "admin@eva-dev.test", password: "Admin#Dev2026", name: "Dev Administrator" },
  employee: { email: "employee@eva-dev.test", password: "Start#Dev2026", name: "Ahmed Employee" },
  busDriver: { email: "busdriver@eva-dev.test", password: "Start#Dev2026", name: "Hassan Bus Driver" },
  truckDriver: { email: "truckdriver@eva-dev.test", password: "Start#Dev2026", name: "Karim Truck Driver" },
};

let token = "";
async function call(method, path, body, { ok = [200, 201, 204] } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!ok.includes(res.status)) throw new Error(`${method} ${path} → ${res.status}: ${data?.detail ?? data?.title ?? text}`);
  return { status: res.status, data };
}
const items = async (path) => (await call("GET", path)).data.items;

async function main() {
  const status = (await call("GET", "/api/setup/status")).data;
  const a = DEV_ACCOUNTS.admin;
  if (status.requiresSetup) {
    if (!SETUP_TOKEN) throw new Error("This database has no administrator yet: set EVA_SETUP_TOKEN to the API's Bootstrap:SetupToken.");
    await call("POST", "/api/setup/admin", { setupToken: SETUP_TOKEN, fullName: a.name, email: a.email, password: a.password });
    console.log("✓ first administrator created");
  }
  const login = await call("POST", "/api/auth/login", { email: a.email, password: a.password }, { ok: [200, 401] });
  if (login.status !== 200)
    throw new Error("An administrator already exists and the DEV admin cannot sign in. This is not the dev database – nothing was changed.");
  token = login.data.accessToken;

  // Company
  const companyName = "EVA Dev Company";
  let company = (await items(`/api/companies?search=${encodeURIComponent(companyName)}&pageSize=10`)).find((c) => c.name === companyName);
  company ??= (await call("POST", "/api/companies", { name: companyName, address: "Nasr City, Cairo", phone: "0222222222", email: "office@eva-dev.test", isActive: true })).data;
  console.log(`✓ company #${company.id}`);

  // Vehicles
  const vehicle = async (kind, plate, body) => {
    const found = (await items(`/api/${kind}?companyId=${company.id}&search=${plate}&pageSize=10`)).find((v) => v.plateNumber === plate);
    return found ?? (await call("POST", `/api/${kind}`, { plateNumber: plate, companyId: company.id, isActive: true, ...body })).data;
  };
  const bus = await vehicle("buses", "DEV-BUS-1", { capacity: 30, model: "Mercedes Tourismo" });
  const truck = await vehicle("trucks", "DEV-TRK-1", { capacity: 12000, model: "MAN TGS" });
  console.log(`✓ bus #${bus.id}, truck #${truck.id}`);

  // People with their logins (created in one transaction by the API)
  const person = async (path, account, body) => {
    const found = (await items(`${path}?companyId=${company.id}&search=${encodeURIComponent(account.name)}&pageSize=10`)).find((x) => x.name === account.name);
    if (found) return found;
    return (await call("POST", path, { name: account.name, companyId: company.id, email: account.email, password: account.password, isActive: true, ...body })).data;
  };
  const busDriver = await person("/api/bus-drivers", DEV_ACCOUNTS.busDriver, { type: "D", licenseNumber: "DEV-BL-1001", phone: "01011111111", vehicleId: bus.id, reassignVehicle: true });
  const truckDriver = await person("/api/truck-drivers", DEV_ACCOUNTS.truckDriver, { type: "C", licenseNumber: "DEV-TL-2001", phone: "01022222222", vehicleId: truck.id, reassignVehicle: true });
  const employee = await person("/api/employees", DEV_ACCOUNTS.employee, {
    phone: "01133333333", department: "Production", pickupLocation: "Abbas El Akkad St, Nasr City", pickupLatitude: 30.0566, pickupLongitude: 31.3301,
  });
  console.log(`✓ bus driver #${busDriver.id}, truck driver #${truckDriver.id}, employee #${employee.id}`);

  // Trips (only if none are planned yet)
  const now = Date.now();
  const at = (h) => new Date(now + h * 3600_000).toISOString();
  if ((await items(`/api/bus-trips?companyId=${company.id}&pageSize=5`)).length === 0) {
    await call("POST", "/api/bus-trips", {
      busId: bus.id, busDriverId: busDriver.id, startTime: at(1), endTime: at(2), routeName: "Morning shift",
      startLocationName: "EVA Depot, Nasr City", startLatitude: 30.0626, startLongitude: 31.3449,
      destinationName: "Factory, 10th of Ramadan", destinationLatitude: 30.2946, destinationLongitude: 31.7425,
      employeeIds: [employee.id],
    });
    console.log("✓ bus trip");
  }
  if ((await items(`/api/truck-trips?companyId=${company.id}&pageSize=5`)).length === 0) {
    await call("POST", "/api/truck-trips", {
      truckId: truck.id, truckDriverId: truckDriver.id, startTime: at(1.5), endTime: at(4), cargoDescription: "20 pallets of ceramic tiles",
      originName: "EVA Warehouse, Obour", originLatitude: 30.2275, originLongitude: 31.4794,
      destinationName: "Customer site, New Cairo", destinationLatitude: 30.0074, destinationLongitude: 31.4913,
    });
    console.log("✓ truck trip");
  }
  console.log("Done. Accounts:");
  for (const [role, acc] of Object.entries(DEV_ACCOUNTS)) console.log(`  ${role.padEnd(12)} ${acc.email}`);
}

main().catch((e) => { console.error("✗ " + e.message); process.exit(1); });
