import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createXpansiveMcpServer } from "./xpansiveServer.js";

const apiBaseUrl = (process.env["XPANSIVE_API_URL"] ?? "http://localhost:3000/api").replace(/\/$/, "");
const token = process.env["XPANSIVE_API_TOKEN"];
const server = createXpansiveMcpServer({
  apiBaseUrl,
  ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
});

await server.connect(new StdioServerTransport());
