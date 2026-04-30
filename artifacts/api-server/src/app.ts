import path from "node:path";
import { existsSync } from "node:fs";
import express, { type Express, type Request, type Response } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { errorHandler, notFoundHandler } from "./middlewares/error";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

app.use("/api/*splat", notFoundHandler);

// In production (e.g. Railway single-service deploy), serve the built
// frontend from the same Express server and fall back to index.html for
// client-side routes. In development this is skipped because the Vite dev
// server serves the frontend on its own port.
if (process.env["NODE_ENV"] === "production") {
  const frontendDist = path.resolve(
    __dirname,
    "../../team-task-manager/dist",
  );

  if (existsSync(frontendDist)) {
    logger.info({ frontendDist }, "Serving built frontend from API server");
    app.use(express.static(frontendDist));
    app.get("/*splat", (_req: Request, res: Response) => {
      res.sendFile(path.join(frontendDist, "index.html"));
    });
  } else {
    logger.warn(
      { frontendDist },
      "NODE_ENV=production but frontend dist not found; not serving frontend",
    );
  }
}

app.use(errorHandler);

export default app;
