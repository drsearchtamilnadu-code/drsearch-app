import { createApp } from "./app.js";
import { config } from "./config.js";
import { migrate } from "./migrate.js";
import { bootstrapAdmin } from "./bootstrap.js";

await migrate();
await bootstrapAdmin();
createApp().listen(config.port, () => console.log(`DR.SEARCH API on :${config.port} (Google mode: ${config.gbpMode})`));
