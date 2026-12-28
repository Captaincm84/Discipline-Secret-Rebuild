import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fetchEcbRates } from "./server/ecb-rates.mjs";

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig(({mode})=>({
  plugins: [react(), tailwindcss(), {
    name:"local-fx-rates",
    configureServer(server) {
      server.middlewares.use("/api/fx-rates",async(req,res)=>{
        if (req.method!=="GET") {res.statusCode=405;res.end();return;}
        try {
          const data=await fetchEcbRates();
          res.setHeader("Content-Type","application/json");res.end(JSON.stringify(data));
        } catch {res.statusCode=502;res.end();}
      });
    }
  }],
  resolve: { alias: { "@": resolve(rootDir, "src") } },
}));
