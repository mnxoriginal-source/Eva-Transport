#!/usr/bin/env node
/**
 * Fills the PRESENTATION database (Eva_Transport_API_Demo) with realistic, fictional data through the public API:
 * 2 companies, 4 buses, 2 trucks, their drivers, 25 employees with pickup points on real Cairo streets, today's
 * trips (one running, two done, two later), a few reports with replies and a few conversations.
 *
 *   PowerShell (API started with:  $env:Bootstrap__SetupToken="<long random>"; dotnet run --launch-profile http-demo-data)
 *   $env:EVA_API="http://localhost:5017"; $env:EVA_SETUP_TOKEN="<same value>"; node Backend/scripts/seed-demo-data.mjs
 *
 * Safety: before writing anything it signs in as the demo administrator and checks that the API's database is
 * Eva_Transport_API_Demo; any other database (the real one, the dev one) → it stops without changes.
 * Trip times are relative to "now", so run it on the day of the presentation (drop the database and re-run).
 * All people, companies and plates are invented; street names and coordinates are real.
 */
const API = (process.env.EVA_API ?? "http://localhost:5017").replace(/\/+$/, "");
const SETUP_TOKEN = process.env.EVA_SETUP_TOKEN ?? "";
const DEMO_DB = "Eva_Transport_API_Demo";

// Presentation logins (demo database only; documented in SETUP_GUIDE.md).
export const DEMO_ADMIN = { email: "admin@eva-demo.test", password: "Demo#Admin2026", name: "Demo Administrator" };
export const DEMO_USER_PASSWORD = "Demo#User2026"; // every non-admin account (first sign-in already done)
const TEMP_PASSWORD = "Demo#Temp2026";

let token = "";
async function call(method, path, body, as = token, attempt = 0) {
  const res = await fetch(API + path, { method, headers: { "Content-Type": "application/json", ...(as ? { Authorization: `Bearer ${as}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  // sign-in is rate-limited per minute: wait and retry (seeding ~30 first sign-ins takes a few minutes)
  if (res.status === 429 && attempt < 30) {
    if (attempt === 0) process.stdout.write("  (sign-in rate limit – waiting)");
    await new Promise((r) => setTimeout(r, 10_000));
    return call(method, path, body, as, attempt + 1);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${data?.detail ?? data?.title ?? text}`);
  return data;
}
const minutes = (m) => new Date(Date.now() + m * 60_000).toISOString();

// ── Data ───────────────────────────────────────────────────────────────────────────────────────────
const COMPANIES = [
  { key: "A", name: "Horizon Ceramics", address: "Industrial Zone A1, El Obour City", phone: "0244470100", email: "transport@horizon-ceramics.test", domain: "horizon-ceramics.test",
    factory: { name: "Horizon Ceramics factory, El Obour", lat: 30.2275, lng: 31.4794 }, garage: { name: "Company garage, Nasr City", lat: 30.0515, lng: 31.3300 } },
  { key: "B", name: "Green Valley Foods", address: "Smart Village, Cairo–Alexandria Desert Road", phone: "0235370200", email: "transport@green-valley.test", domain: "green-valley.test",
    factory: { name: "Green Valley Foods, Smart Village", lat: 30.07194, lng: 31.01852 }, garage: { name: "Company garage, New Maadi", lat: 29.9700, lng: 31.3050 } },
];
const BUSES = [
  { company: "A", plate: "ق ب ع 2731", model: "Mercedes Tourismo", capacity: 49 },
  { company: "A", plate: "ق ب ع 2732", model: "King Long XMQ6127", capacity: 33 },
  { company: "B", plate: "س ص ع 5410", model: "Mercedes MCV 500", capacity: 49 },
  { company: "B", plate: "س ص ع 5411", model: "Toyota Coaster", capacity: 26 },
];
const TRUCKS = [
  { company: "A", plate: "ن ق ل 8120", model: "MAN TGS 26.400", capacity: 18000 },
  { company: "B", plate: "ن ق ل 8264", model: "Isuzu NQR (refrigerated)", capacity: 5000 },
];
const BUS_DRIVERS = [
  { company: "A", bus: 0, name: "Hassan Mahmoud", phone: "01012345601", license: "D-48213" },
  { company: "A", bus: 1, name: "Mostafa Ibrahim", phone: "01012345602", license: "D-48377" },
  { company: "B", bus: 2, name: "Tarek Fathy", phone: "01112345603", license: "D-51920" },
  { company: "B", bus: 3, name: "Sherif Adel", phone: "01112345604", license: "D-52044" },
];
const TRUCK_DRIVERS = [
  { company: "A", truck: 0, name: "Karim Saeed", phone: "01212345605", license: "C-77102" },
  { company: "B", truck: 1, name: "Walid Nabil", phone: "01212345606", license: "C-77356" },
];
// Real streets (OpenStreetMap); grouped by the bus that picks them up, in pickup order.
const EMPLOYEES = [
  // Horizon Ceramics – bus 1, Nasr City (running now)
  { company: "A", bus: 0, name: "Ahmed Samir", dept: "Production", at: "Abbas El Akkad St, Nasr City (شارع عباس العقاد)", lat: 30.05388, lng: 31.33835 },
  { company: "A", bus: 0, name: "Mona Adel", dept: "Quality", at: "Youssef Abbas St, Nasr City (شارع يوسف عباس)", lat: 30.05443, lng: 31.32475 },
  { company: "A", bus: 0, name: "Omar Khaled", dept: "Production", at: "El Tayaran St, Nasr City (شارع الطيران)", lat: 30.05475, lng: 31.32728 },
  { company: "A", bus: 0, name: "Sara Mostafa", dept: "Packaging", at: "Ismail El Qabbani St, Nasr City (شارع إسماعيل القباني)", lat: 30.05836, lng: 31.32415 },
  { company: "A", bus: 0, name: "Youssef Hany", dept: "Maintenance", at: "Ibrahim Shawki St, Nasr City (شارع إبراهيم شوقي)", lat: 30.05942, lng: 31.33307 },
  { company: "A", bus: 0, name: "Nour Ashraf", dept: "Quality", at: "El Batrawy St, Nasr City (شارع البطراوي)", lat: 30.06167, lng: 31.33367 },
  { company: "A", bus: 0, name: "Karim Tamer", dept: "Warehouse", at: "Abbas El Akkad St – north, Nasr City (شارع عباس العقاد)", lat: 30.06176, lng: 31.33718 },
  // Horizon Ceramics – bus 2, Heliopolis (done this morning)
  { company: "A", bus: 1, name: "Laila Hossam", dept: "Production", at: "El Nasr Road, Nasr City (طريق النصر)", lat: 30.06863, lng: 31.33778 },
  { company: "A", bus: 1, name: "Mahmoud Reda", dept: "Production", at: "Rabaa El Adawiya, Nasr City (رابعة العدوية)", lat: 30.07172, lng: 31.33705 },
  { company: "A", bus: 1, name: "Dina Wael", dept: "Packaging", at: "Sour Dar El Defaa El Gawy St (شارع سور دار الدفاع الجوي)", lat: 30.07470, lng: 31.33748 },
  { company: "A", bus: 1, name: "Amr Sherif", dept: "Maintenance", at: "Ahmed Tayseer St, Heliopolis (شارع أحمد تيسير)", lat: 30.07608, lng: 31.32726 },
  { company: "A", bus: 1, name: "Heba Magdy", dept: "Quality", at: "El Sayed El Merghany St, Heliopolis (شارع السيد الميرغني)", lat: 30.08450, lng: 31.32908 },
  { company: "A", bus: 1, name: "Islam Fouad", dept: "Warehouse", at: "El Thawra St, Korba (شارع الثورة، الكوربة)", lat: 30.09079, lng: 31.32405 },
  { company: "A", bus: 1, name: "Rana Tarek", dept: "Production", at: "El Ahram St, Heliopolis (شارع الأهرام)", lat: 30.09198, lng: 31.32234 },
  // Green Valley Foods – bus 3, Maadi (done this morning)
  { company: "B", bus: 2, name: "Mariam Ehab", dept: "Logistics", at: "Corniche St, New Maadi (شارع الكورنيش)", lat: 29.97758, lng: 31.31273 },
  { company: "B", bus: 2, name: "Ali Hassan", dept: "Production", at: "El Esraa St, New Maadi (شارع الإسراء)", lat: 29.97939, lng: 31.31540 },
  { company: "B", bus: 2, name: "Yasmin Nabil", dept: "Quality", at: "Carrefour St, Maadi (شارع كارفور)", lat: 29.97905, lng: 31.31700 },
  { company: "B", bus: 2, name: "Khaled Amin", dept: "Production", at: "Ring Road at Carrefour Maadi (الدائري عند كارفور المعادي)", lat: 29.98543, lng: 31.31379 },
  { company: "B", bus: 2, name: "Salma Yasser", dept: "Packaging", at: "Road 9, Maadi (شارع 9)", lat: 29.9605, lng: 31.2580 },
  { company: "B", bus: 2, name: "Hossam Gamal", dept: "Warehouse", at: "El Moneeb Bridge (كوبري المنيب)", lat: 29.99233, lng: 31.23679 },
  // Green Valley Foods – bus 4, Giza (later today)
  { company: "B", bus: 3, name: "Nada Essam", dept: "Logistics", at: "El Moneeb Square (ميدان المنيب)", lat: 29.98194, lng: 31.21202 },
  { company: "B", bus: 3, name: "Mohamed Sayed", dept: "Production", at: "El Remaya Square (ميدان الرماية)", lat: 29.98893, lng: 31.12872 },
  { company: "B", bus: 3, name: "Aya Hamdy", dept: "Quality", at: "Sahrawy El Ahram Axis (محور صحاري الأهرام)", lat: 29.99899, lng: 31.09448 },
  { company: "B", bus: 3, name: "Tamer Lotfy", dept: "Maintenance", at: "Cairo–Alexandria Desert Road (طريق القاهرة الإسكندرية الصحراوي)", lat: 30.02314, lng: 31.07656 },
  { company: "B", bus: 3, name: "Reem Osama", dept: "Production", at: "Abu Rawash Road (طريق أبو رواش)", lat: 30.06365, lng: 31.02501 },
];
const email = (name, domain) => `${name.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/\s+/g, ".")}@${domain}`;

// ── Seeding ────────────────────────────────────────────────────────────────────────────────────────
async function firstSignIn(emailAddress) {
  const l = await call("POST", "/api/auth/login", { email: emailAddress, password: TEMP_PASSWORD }, "");
  const r = await call("POST", "/api/auth/change-password", { currentPassword: TEMP_PASSWORD, newPassword: DEMO_USER_PASSWORD }, l.accessToken);
  return r.accessToken;
}

async function main() {
  const status = await call("GET", "/api/setup/status", undefined, "");
  if (status.requiresSetup) {
    if (!SETUP_TOKEN) throw new Error("This database has no administrator yet: set EVA_SETUP_TOKEN to the API's Bootstrap:SetupToken.");
    await call("POST", "/api/setup/admin", { setupToken: SETUP_TOKEN, fullName: DEMO_ADMIN.name, email: DEMO_ADMIN.email, password: DEMO_ADMIN.password }, "");
  }
  const login = await call("POST", "/api/auth/login", { email: DEMO_ADMIN.email, password: DEMO_ADMIN.password }, "").catch(() => null);
  if (!login) throw new Error("The demo administrator cannot sign in: this is not the demo database. Nothing was changed.");
  token = login.accessToken;
  const adminId = login.user.id;
  const sys = await call("GET", "/api/dashboard/system-status");
  if (sys.databaseName !== DEMO_DB) throw new Error(`The API uses "${sys.databaseName}", not ${DEMO_DB}. Stopping without changes.`);
  if ((await call("GET", `/api/companies?search=${encodeURIComponent(COMPANIES[0].name)}`)).items.length) {
    console.log("The demo data is already there. To start over: DROP DATABASE [Eva_Transport_API_Demo], restart the API, run this again.");
    return;
  }

  const company = {};
  for (const c of COMPANIES) company[c.key] = { ...c, id: (await call("POST", "/api/companies", { name: c.name, address: c.address, phone: c.phone, email: c.email, isActive: true })).id };
  const buses = [], trucks = [];
  for (const b of BUSES) buses.push({ ...b, id: (await call("POST", "/api/buses", { plateNumber: b.plate, model: b.model, capacity: b.capacity, companyId: company[b.company].id, isActive: true })).id });
  for (const t of TRUCKS) trucks.push({ ...t, id: (await call("POST", "/api/trucks", { plateNumber: t.plate, model: t.model, capacity: t.capacity, companyId: company[t.company].id, isActive: true })).id });
  console.log(`✓ 2 companies, ${buses.length} buses, ${trucks.length} trucks`);

  const busDrivers = [], truckDrivers = [], employees = [];
  for (const d of BUS_DRIVERS) {
    const r = await call("POST", "/api/bus-drivers", { name: d.name, type: "D", licenseNumber: d.license, phone: d.phone, companyId: company[d.company].id, email: email(d.name, company[d.company].domain), password: TEMP_PASSWORD, vehicleId: buses[d.bus].id, isActive: true });
    busDrivers.push({ ...d, id: r.id, userId: r.userId, email: email(d.name, company[d.company].domain) });
  }
  for (const d of TRUCK_DRIVERS) {
    const r = await call("POST", "/api/truck-drivers", { name: d.name, type: "C", licenseNumber: d.license, phone: d.phone, companyId: company[d.company].id, email: email(d.name, company[d.company].domain), password: TEMP_PASSWORD, vehicleId: trucks[d.truck].id, isActive: true });
    truckDrivers.push({ ...d, id: r.id, userId: r.userId, email: email(d.name, company[d.company].domain) });
  }
  for (const [i, e] of EMPLOYEES.entries()) {
    const r = await call("POST", "/api/employees", { name: e.name, companyId: company[e.company].id, email: email(e.name, company[e.company].domain), password: TEMP_PASSWORD,
      phone: `011${String(20000000 + i * 7919).padStart(8, "0")}`, department: e.dept, pickupLocation: e.at, pickupLatitude: e.lat, pickupLongitude: e.lng, isActive: true });
    employees.push({ ...e, id: r.id, userId: r.userId, email: email(e.name, company[e.company].domain) });
  }
  console.log(`✓ ${busDrivers.length} bus drivers, ${truckDrivers.length} truck drivers, ${employees.length} employees (with logins)`);

  // first sign-in for everyone, so the presenter can log in straight away with the demo password
  const tokens = {};
  for (const p of [...busDrivers, ...truckDrivers, ...employees]) tokens[p.email] = await firstSignIn(p.email);
  console.log("✓ all non-admin accounts use the demo password");

  // ── Today's trips ──
  const busTrip = async (bus, routeName, startMin, durationMin, c) => {
    const people = employees.filter((e) => e.bus === bus);
    return (await call("POST", "/api/bus-trips", {
      busId: buses[bus].id, busDriverId: busDrivers.find((d) => d.bus === bus).id, startTime: minutes(startMin), endTime: minutes(startMin + durationMin), routeName,
      startLocationName: c.garage.name, startLatitude: c.garage.lat, startLongitude: c.garage.lng,
      destinationName: c.factory.name, destinationLatitude: c.factory.lat, destinationLongitude: c.factory.lng,
      employeeIds: people.map((e) => e.id),
    })).id;
  };
  const setStatus = (path, status, note) => call("PATCH", `${path}/status`, { status, note });
  const pickup = (trip, emp, status) => call("PATCH", `/api/bus-trips/${trip}/employees/${emp}/pickup`, { status });

  // Horizon bus 2 – Heliopolis, done this morning (one worker absent)
  const t2 = await busTrip(1, "Morning shift – Heliopolis", -190, 70, company.A);
  await setStatus(`/api/bus-trips/${t2}`, "InProgress");
  for (const [i, e] of employees.filter((x) => x.bus === 1).entries()) await pickup(t2, e.id, i === 3 ? "Absent" : "PickedUp");
  await setStatus(`/api/bus-trips/${t2}`, "Completed");
  // Green Valley bus 3 – Maadi, done this morning
  const t4 = await busTrip(2, "Morning shift – Maadi", -170, 75, company.B);
  await setStatus(`/api/bus-trips/${t4}`, "InProgress");
  for (const e of employees.filter((x) => x.bus === 2)) await pickup(t4, e.id, "PickedUp");
  await setStatus(`/api/bus-trips/${t4}`, "Completed");
  // Horizon bus 1 – Nasr City, running now (3 picked up, 4 still waiting)
  const t1 = await busTrip(0, "Morning shift – Nasr City", -20, 75, company.A);
  await setStatus(`/api/bus-trips/${t1}`, "InProgress");
  for (const e of employees.filter((x) => x.bus === 0).slice(0, 3)) await pickup(t1, e.id, "PickedUp");
  // later today
  const t3 = await busTrip(0, "Evening shift – Nasr City", 300, 75, company.A);
  const t5 = await busTrip(3, "Mid-day shift – Giza", 90, 70, company.B);
  console.log(`✓ bus trips: #${t1} running, #${t2} and #${t4} done, #${t3} and #${t5} later today`);

  const d1 = (await call("POST", "/api/truck-trips", { truckId: trucks[0].id, truckDriverId: truckDrivers[0].id, startTime: minutes(-40), endTime: minutes(80),
    cargoDescription: "18 pallets of porcelain floor tiles (12.6 t)", originName: company.A.factory.name, originLatitude: company.A.factory.lat, originLongitude: company.A.factory.lng,
    destinationName: "Building-materials store, 90th St, New Cairo", destinationLatitude: 30.0074, destinationLongitude: 31.4913 })).id;
  await setStatus(`/api/truck-trips/${d1}`, "InProgress");
  const d2 = (await call("POST", "/api/truck-trips", { truckId: trucks[1].id, truckDriverId: truckDrivers[1].id, startTime: minutes(120), endTime: minutes(210),
    cargoDescription: "Chilled dairy products (2.4 t)", originName: company.B.factory.name, originLatitude: company.B.factory.lat, originLongitude: company.B.factory.lng,
    destinationName: "Hypermarket warehouse, 6th of October", destinationLatitude: 29.9285, destinationLongitude: 30.9235 })).id;
  console.log(`✓ deliveries: DEL-${d1} on the road, DEL-${d2} later today`);

  // ── Reports ──
  const asUser = (p) => tokens[p.email];
  const mona = employees.find((e) => e.name === "Mona Adel"), mariam = employees.find((e) => e.name === "Mariam Ehab");
  const hassan = busDrivers[0], karim = truckDrivers[0];
  const r1 = (await call("POST", "/api/reports", { type: "Operational", title: "The morning bus arrived 15 minutes late", description: "Yesterday the bus reached Youssef Abbas St at 07:35 instead of 07:20, so we started the shift late.", priority: "Medium" }, asUser(mona))).report.id;
  await call("POST", `/api/reports/${r1}/status`, { status: "InProgress", note: "We are checking yesterday's GPS trail with the driver." });
  await call("POST", `/api/reports/${r1}/comments`, { note: "Thanks for telling us – the pickup time has been moved 10 minutes earlier from Sunday." });
  const r2 = (await call("POST", "/api/reports", { type: "BusMaintenance", title: "Brake noise on the front wheels", description: "Squealing from the front brakes when stopping at low speed.", priority: "High", busId: buses[0].id }, asUser(hassan))).report.id;
  await call("POST", `/api/reports/${r2}/status`, { status: "InProgress", note: "Workshop booked for Thursday evening after the last trip." });
  const r3 = (await call("POST", "/api/reports", { type: "Incident", title: "Road blocked near the Suez Road exit", description: "Accident on the Ring Road before the Suez Road exit, traffic stopped.", priority: "Medium", truckId: trucks[0].id, truckTripId: d1 }, asUser(karim))).report.id;
  await call("POST", `/api/reports/${r3}/status`, { status: "Resolved", note: "Take the Suez Road via El Obour instead.", resolutionDetails: "Driver re-routed via El Obour; the customer was told about the 20-minute delay." });
  await call("POST", "/api/reports", { type: "EmployeeRequest", title: "Please add a pickup point on Road 9", description: "Two of us live on Road 9 in Maadi; a stop there would save us a 15-minute walk.", priority: "Low" }, asUser(mariam));
  console.log("✓ 4 reports (open, in progress ×2, resolved)");

  // ── Conversations ──
  const ahmed = employees.find((e) => e.name === "Ahmed Samir"), tarek = busDrivers[2];
  const c1 = await call("POST", "/api/conversations", { participantUserIds: [hassan.userId], message: "I will be late" }, asUser(ahmed));
  await call("POST", `/api/conversations/${c1.id}/messages`, { content: "OK, I'll wait two minutes at your stop." }, asUser(hassan));
  const c2 = await call("POST", "/api/conversations", { participantUserIds: [adminId], message: "Morning trip done – all six workers dropped at the factory gate." }, asUser(tarek));
  await call("POST", `/api/conversations/${c2.id}/messages`, { content: "Thanks Tarek. Sherif takes the mid-day shift today." });
  const c3 = await call("POST", "/api/conversations", { participantUserIds: [adminId], message: "On the road with DEL-" + d1 + ", ETA at the store around noon." }, asUser(karim));
  await call("POST", "/api/notifications/broadcast", { title: "Holiday schedule", message: "No trips on Friday. Saturday trips run at the usual times.", companyId: company.A.id });
  console.log(`✓ 3 conversations and a broadcast (#${c1.id}, #${c2.id}, #${c3.id})`);

  // ── Quick logins without data (listed in START_HERE.md) ──
  const quick = [
    { role: "Admin", fullName: "Dev Administrator", email: "admin@eva-dev.test", password: "Admin#Dev2026" },
    { role: "BusDriver", fullName: "Dev Bus Driver", email: "busdriver@eva-dev.test", password: "BusDriver123456789$", phoneNumber: "01090000001", companyId: company.A.id, licenseType: "D", licenseNumber: "DEV-BUS-001" },
    { role: "TruckDriver", fullName: "Dev Truck Driver", email: "truckdriver@eva-dev.test", password: "TruckDriver123456789$", phoneNumber: "01090000002", companyId: company.A.id, licenseType: "C", licenseNumber: "DEV-TRK-001" },
    { role: "Employee", fullName: "Dev Employee", email: "employee@eva-dev.test", password: "Employee123456789$", phoneNumber: "01090000003", companyId: company.A.id, department: "Production",
      pickupLocation: "Abbas El Akkad St, Nasr City", pickupLatitude: 30.0596, pickupLongitude: 31.3404 },
  ];
  for (const { password, ...q } of quick) {
    await call("POST", "/api/users", { ...q, password: TEMP_PASSWORD, isActive: true });
    const l = await call("POST", "/api/auth/login", { email: q.email, password: TEMP_PASSWORD }, "");
    await call("POST", "/api/auth/change-password", { currentPassword: TEMP_PASSWORD, newPassword: password }, l.accessToken);
  }
  console.log("✓ 4 quick logins (@eva-dev.test, no trips)");

  console.log(`\nDone. Admin: ${DEMO_ADMIN.email}. Everyone else: the demo password. Example accounts:`);
  for (const p of [busDrivers[0], truckDrivers[0], ahmed, mona]) console.log("  " + p.email);
}

main().catch((e) => { console.error("✗ " + e.message); process.exit(1); });
