import { writeFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

/** `npm run charter`: draws the charter from the code of the app. */
const server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "warn" });
const { page } = await server.ssrLoadModule("/src/charter/write.tsx");
writeFileSync("../CHARTER.html", page);
console.log(`CHARTER.html: ${Math.round(page.length / 1024)} KB`);
await server.close();
