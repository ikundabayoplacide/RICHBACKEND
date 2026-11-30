import dotenv from "dotenv";
dotenv.config();

import { performBackup } from "../utils/backupService";

async function main() {
  console.log("=".repeat(50));
  console.log("🧪 Testing Database Backup");
  console.log("=".repeat(50));

  if (!process.env.GOOGLE_DRIVE_UPLOAD_URL) throw new Error("GOOGLE_DRIVE_UPLOAD_URL not set in .env");
  if (!process.env.DB_NAME) throw new Error("DB_NAME not set in .env");

  const result = await performBackup();
  console.log("✅ TEST PASSED:", result.filename, `(${result.attempts} attempt(s))`);
  console.log("Check your Google Drive folder for the backup file.");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ TEST FAILED:", err.message);
  process.exit(1);
});
