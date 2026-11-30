import cron from "node-cron";
import { exec } from "child_process";
import { promisify } from "util";
import { performBackup } from "./backupService";

const execAsync = promisify(exec);

const schedule = process.env.BACKUP_CRON_SCHEDULE || "0 17 * * *";
const timezone = process.env.BACKUP_TIMEZONE || "Africa/Kigali";

async function runStartupChecks() {
  const { DB_HOST, DB_USER, DB_NAME, GOOGLE_DRIVE_UPLOAD_URL } = process.env;

  console.info("[Backup Cron] --- Startup Checks ---");
  console.info("[Backup Cron] DB_HOST=" + (DB_HOST || "NOT SET") + ", DB_USER=" + (DB_USER || "NOT SET") + ", DB_NAME=" + (DB_NAME || "NOT SET"));
  console.info("[Backup Cron] GOOGLE_DRIVE_UPLOAD_URL=" + (GOOGLE_DRIVE_UPLOAD_URL ? "set" : "NOT SET"));
  console.info("[Backup Cron] Schedule=" + schedule + " Timezone=" + timezone);

  try {
    const { stdout } = await execAsync("which mysqldump");
    console.info("[Backup Cron] mysqldump found at: " + stdout.trim());
  } catch {
    console.error("[Backup Cron] mysqldump NOT FOUND - install mysql-client on this server");
  }

  try {
    await execAsync(
      "mysqladmin -h " + DB_HOST + " -P " + (process.env.DB_PORT || 3306) + " -u " + DB_USER + " ping",
      { env: { ...process.env, MYSQL_PWD: process.env.DB_PASSWORD } }
    );
    console.info("[Backup Cron] DB connection: reachable");
  } catch (err: any) {
    console.error("[Backup Cron] DB connection FAILED: " + (err.message?.split("\n")[0] || err.message));
  }

  console.info("[Backup Cron] --- End Checks ---");
}

runStartupChecks();

if (!cron.validate(schedule)) {
  console.error("[Backup Cron] Invalid cron schedule: " + schedule + ". Backup will NOT be scheduled.");
} else {
  cron.schedule(
    schedule,
    async () => {
      console.info("[Backup Cron] Triggered at " + new Date().toISOString());
      try {
        await performBackup();
        console.info("[Backup Cron] Done.");
      } catch (err: any) {
        console.error("[Backup Cron] Backup failed: " + err.message);
      }
    },
    { timezone }
  );

  console.info("[Backup Cron] Scheduled: " + schedule + " (timezone: " + timezone + ")");
}

export {};
