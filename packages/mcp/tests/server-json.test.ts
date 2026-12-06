import pkg from "../package.json" with { type: "json" };
import server from "../server.json" with { type: "json" };

/** server.json is what the MCP Registry lists: it has to name the package and version npm has. */
describe("server.json", () => {
  it("matches package.json", () => {
    expect(server.name).toBe(pkg.mcpName);
    expect(server.version).toBe(pkg.version);
    expect(server.packages).toEqual([expect.objectContaining({ identifier: pkg.name, version: pkg.version })]);
  });

  it("keeps the registry's limits and points to the hosted server", () => {
    expect(server.description.length).toBeLessThanOrEqual(100);
    expect(server.remotes).toEqual([{ type: "streamable-http", url: "https://mcp.weekwise.dev" }]);
  });
});
