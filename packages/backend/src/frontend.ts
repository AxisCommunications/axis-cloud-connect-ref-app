/*
 * Copyright (C) 2026 Axis Communications AB, Lund, Sweden
 *
 * Use of this source code is governed by an MIT-style
 * license that can be found in the LICENSE file or at
 * https://opensource.org/licenses/MIT.
 */

import { extname, resolve, sep } from "node:path";

import express, { type Express } from "express";

const BACKEND_PATH = /^\/(api|auth)(\/|$)/i;

/**
 * Serve the built frontend from the backend's own origin. Register it after the
 * backend routes so they take precedence.
 */
export function serveFrontend(app: Express, directory: string): void {
  const root = resolve(directory);
  const hashedAssets = `${resolve(root, "assets")}${sep}`;

  app.use(
    express.static(root, {
      redirect: false,
      setHeaders: (res, filePath) => {
        // Vite puts a content hash in the file names under assets/.
        res.set(
          "Cache-Control",
          filePath.startsWith(hashedAssets) ? "public, max-age=31536000, immutable" : "no-cache",
        );
      },
    }),
  );

  // Paths without a file extension are client-side routes.
  app.get("/{*path}", (req, res, next) => {
    if (BACKEND_PATH.test(req.path) || extname(req.path) !== "") {
      next();
      return;
    }
    res.set("Cache-Control", "no-cache");
    res.sendFile("index.html", { root });
  });
}
