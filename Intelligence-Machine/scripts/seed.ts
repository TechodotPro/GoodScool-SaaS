/** Opens (creating if needed) the two synthetic demo workspaces in the configured database. Safe to re-run. */
import { loadConfig } from "../src/app/config.js";
import { Service } from "../src/app/service.js";
import { Store } from "../src/db/store.js";

const config = loadConfig(process.env as Record<string, string | undefined>);
const svc = new Service(new Store(config.dbPath), config);
for (const d of svc.demoList()) {
  const { user } = svc.openDemo(d.key);
  const p = svc.getProfile(user.id);
  console.log(`${d.label}: workspace ${user.id}, ${p.tasks.length} responsibilities, ${p.statements.length} profile statements`);
}
console.log(`Database: ${config.dbPath}. Demo workspaces are also created on first click in the app.`);
