/*
 * Copyright (C) 2026 Axis Communications AB, Lund, Sweden
 *
 * Use of this source code is governed by an MIT-style
 * license that can be found in the LICENSE file or at
 * https://opensource.org/licenses/MIT.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "./index";

const INDEX_HTML = "<title>Frontend</title>";

let directory: string;
let server: Server | undefined;

const start = async (frontendDirectory: string): Promise<string> => {
  vi.stubEnv("FRONTEND_DIST_DIR", frontendDirectory);
  vi.stubEnv("CORS_ORIGIN", "https://app.example.com");
  const { app } = createApp();
  const listening = app.listen(0);
  server = listening;
  await new Promise((resolve) => listening.once("listening", resolve));
  return `http://127.0.0.1:${(listening.address() as AddressInfo).port}`;
};

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "frontend-"));
  mkdirSync(join(directory, "assets"));
  writeFileSync(join(directory, "index.html"), INDEX_HTML);
  writeFileSync(join(directory, "assets", "main-abc123.js"), "export {};");
});

afterEach(() => {
  server?.close();
  server = undefined;
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true });
});

describe("serving the frontend", () => {
  it.each(["/", "/devices/ABC123/live-view", "/error?code=INVALID_STATE"])(
    "should return index.html for %s",
    async (path) => {
      const response = await fetch(`${await start(directory)}${path}`);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(INDEX_HTML);
      expect(response.headers.get("cache-control")).toBe("no-cache");
    },
  );

  it("should cache hashed assets", async () => {
    const response = await fetch(`${await start(directory)}/assets/main-abc123.js`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  });

  it.each([
    ["/health", 200],
    ["/api/session-info", 401],
    ["/callback", 302],
    ["/auth/login", 302],
    ["/api/unknown", 404],
    ["/auth/unknown", 404],
    ["/assets/missing.js", 404],
  ])("should not return index.html for %s", async (path, status) => {
    const response = await fetch(`${await start(directory)}${path}`, { redirect: "manual" });
    expect(response.status).toBe(status);
    expect(await response.text()).not.toBe(INDEX_HTML);
  });

  it("should serve no frontend by default", async () => {
    const response = await fetch(`${await start("")}/`);
    expect(response.status).toBe(404);
  });
});
