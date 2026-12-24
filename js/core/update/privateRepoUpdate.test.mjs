import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  createAppUpdateInstaller,
  isValidReleaseUrl,
  normalizePayload
} = require("../../../services/webos/src/appUpdateInstaller.js");

test("isValidReleaseUrl accepts private krs-13/NuvioArc-webOS API asset URL and rejects foreign hosts", () => {
  assert.equal(
    isValidReleaseUrl(
      "https://api.github.com/repos/krs-13/NuvioArc-webOS/releases/assets/936181072"
    ),
    true
  );
  assert.equal(
    isValidReleaseUrl(
      "https://api.github.com/repos/other/repo/releases/assets/936181072"
    ),
    false
  );
  assert.equal(
    isValidReleaseUrl(
      "https://github.com/krs-13/NuvioArc-webOS/releases/download/1.8.2/NuvioTV-webOS-1.8.2.ipk"
    ),
    true
  );
});

test("normalizePayload preserves optional authToken", () => {
  const hash = "a".repeat(64);
  const parsed = normalizePayload({
    url: "https://api.github.com/repos/krs-13/NuvioArc-webOS/releases/assets/123",
    sha256: hash,
    authToken: "  ghp_example_token  "
  });
  assert.equal(parsed.authToken, "ghp_example_token");
});

test("download sends Authorization + octet-stream only to api.github.com and strips it on redirect", async () => {
  const payload = Buffer.from("fake-ipk-bytes");
  const sha256 = createHash("sha256").update(payload).digest("hex");
  const seenRequests = [];

  const mockHttps = {
    request(options, callback) {
      seenRequests.push({ hostname: options.hostname, headers: { ...options.headers } });
      const req = new EventEmitter();
      req.setTimeout = () => {};
      req.destroy = () => {};
      req.end = () => {
        const res = new EventEmitter();
        res.resume = () => {};
        if (options.hostname === "api.github.com") {
          res.statusCode = 302;
          res.headers = {
            location: "https://objects.githubusercontent.com/github-production-release-asset/123"
          };
          callback(res);
          return;
        }
        res.statusCode = 200;
        res.headers = { "content-length": String(payload.length) };
        callback(res);
        queueMicrotask(() => {
          res.emit("data", payload);
          res.emit("end");
        });
      };
      return req;
    }
  };

  const mockFs = {
    existsSync: () => true,
    mkdirSync: () => {},
    openSync: () => 42,
    fchmodSync: () => {},
    writeSync: (_fd, buf) => buf.length,
    closeSync: () => {},
    unlinkSync: () => {},
    readFileSync: () => "installed\n"
  };

  const mockSpawn = () => {
    const child = new EventEmitter();
    child.unref = () => {};
    return child;
  };

  const installer = createAppUpdateInstaller({
    fs: mockFs,
    https: mockHttps,
    spawn: mockSpawn,
    now: () => 1000,
    pollIntervalMs: 5,
    installStartTimeoutMs: 50,
    installTimeoutMs: 200
  });

  const started = installer.start({
    url: "https://api.github.com/repos/krs-13/NuvioArc-webOS/releases/assets/936181072",
    sha256,
    authToken: "ghp_test_secret"
  });
  assert.equal(started.returnValue, true);

  await new Promise((resolve) => setTimeout(resolve, 60));

  assert.equal(seenRequests.length, 2);
  assert.equal(seenRequests[0].hostname, "api.github.com");
  assert.equal(seenRequests[0].headers.Accept, "application/octet-stream");
  assert.equal(seenRequests[0].headers.Authorization, "Bearer ghp_test_secret");
  assert.equal(seenRequests[1].hostname, "objects.githubusercontent.com");
  assert.equal(seenRequests[1].headers.Authorization, undefined);
  assert.equal(seenRequests[1].headers.Accept, "*/*");
});
