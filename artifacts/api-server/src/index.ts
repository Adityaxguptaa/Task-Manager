import "dotenv/config";
import path from "node:path";
import dotenv from "dotenv";
import app from "./app";
import { logger } from "./lib/logger";

// Also load a project-root .env so monorepo deployments (Railway, local VS Code,
// etc.) can keep a single .env file at the repo root.
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
