import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("tauri config", () => {
  it("enables the asset protocol used by image previews", () => {
    const configPath = resolve(import.meta.dirname, "../../src-tauri/tauri.conf.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));

    expect(config.app.security.assetProtocol).toMatchObject({
      enable: true,
      scope: [],
    });
  });
});
