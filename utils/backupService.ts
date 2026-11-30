import { exec } from "child_process";
import { promisify } from "util";
import { appendFileSync, mkdirSync } from "fs";
import { join } from "path";
import axios from "axios";

const execAsync = promisify(exec);

const RETRY_DELAY = 2 * 60 * 1000;
const MAX_RETRIES = 3;
const LOG_DIR = join(process.env.HOME || process.cwd(), "logs");
const LOG_FILE = join(LOG_DIR, "backup.log");

// In-memory last result — readable via /backup/status
export let lastBackupResult: {
  success: boolean;
  filename?: string;
  attempts?: number;
  error?: string;
  timestamp: string;
} | null = null;

function log(level: "INFO" | "WARN" | "ERROR", message: string) {
  const line = `[${new Date().toISOString()}] [Backup] [${level}] ${message}`;
  console[level === "ERROR" ? "error" : level === "WARN" ? "warn" : "info"](line);
  try {
    mkdirSync(LOG_DIR, { recursive: true });
    appendFileSync(LOG_FILE, line + "\n");
  } catch {
    // log dir not writable — console only
  }
}

function generateFilename(): string {
  return `backup_${new Date().toISOString().replace(/:/g, "-").replace(/\..+/, "")}.sql`;
}

async function createDatabaseDump(): Promise<{ content: string; filename: string }> {
  const filename = generateFilename();
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;

  if (!DB_HOST || !DB_USER || !DB_NAME) {
    throw new Error(`Missing DB env vars — DB_HOST=${DB_HOST}, DB_USER=${DB_USER}, DB_NAME=${DB_NAME}`);
  }

  const command = `mysqldump -h ${DB_HOST} -P ${DB_PORT || 3306} -u ${DB_USER} ${DB_NAME}`;

  const { stdout, stderr } = await execAsync(command, {
    env: { ...process.env, MYSQL_PWD: DB_PASSWORD },
    maxBuffer: 50 * 1024 * 1024,
  });

  if (stderr) log("WARN", `mysqldump stderr: ${stderr}`);
  if (!stdout) throw new Error("Database dump is empty");

  log("INFO", `Dump created: ${filename} (${(stdout.length / 1024 / 1024).toFixed(2)} MB)`);
  return { content: stdout, filename };
}

async function uploadToGoogleDrive(content: string, filename: string): Promise<void> {
  const uploadUrl = process.env.GOOGLE_DRIVE_UPLOAD_URL;
  if (!uploadUrl) throw new Error("GOOGLE_DRIVE_UPLOAD_URL is not set");

  log("INFO", `Uploading ${filename} to Google Drive...`);

  const response = await axios.post(
    uploadUrl,
    new URLSearchParams({ filename, file: Buffer.from(content).toString("base64") }),
    { headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: 300000 }
  );

  if (!response.data?.success) {
    throw new Error(response.data?.message || "Upload failed");
  }

  log("INFO", `Uploaded successfully: ${response.data.fileId}`);
}

export async function performBackup(): Promise<{ success: boolean; filename: string; attempts: number }> {
  log("INFO", `Starting backup (max ${MAX_RETRIES} attempts)`);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      log("INFO", `Attempt #${attempt}`);
      const { content, filename } = await createDatabaseDump();
      await uploadToGoogleDrive(content, filename);
      log("INFO", `Backup completed on attempt #${attempt}: ${filename}`);

      lastBackupResult = { success: true, filename, attempts: attempt, timestamp: new Date().toISOString() };
      return { success: true, filename, attempts: attempt };
    } catch (error: any) {
      log("ERROR", `Attempt #${attempt} failed: ${error.message}`);
      if (attempt < MAX_RETRIES) {
        log("INFO", `Retrying in 2 minutes...`);
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
      }
    }
  }

  const errorMsg = `All ${MAX_RETRIES} attempts failed`;
  log("ERROR", errorMsg);
  lastBackupResult = { success: false, error: errorMsg, attempts: MAX_RETRIES, timestamp: new Date().toISOString() };
  throw new Error(errorMsg);
}
