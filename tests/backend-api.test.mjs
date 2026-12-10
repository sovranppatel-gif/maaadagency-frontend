import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import typescript from "typescript";

const source = await readFile(new URL("../src/lib/backend-api.ts", import.meta.url), "utf8");
const javascript = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2020 },
}).outputText;
const { resolveBackendApiUrl } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);

test("backend URL normalizes a configured API prefix", () => {
  assert.equal(resolveBackendApiUrl("https://api.example.test/api///", "production"), "https://api.example.test/api");
  assert.equal(resolveBackendApiUrl("", "development"), "http://localhost:5000/api");
});

test("production requires an explicit valid backend URL without duplicated API path or secrets", () => {
  assert.throws(() => resolveBackendApiUrl("", "production"), /BACKEND_API_URL is required/);
  for (const url of [
    "https://api.example.test",
    "https://api.example.test/api/api",
    "https://user:secret@api.example.test/api",
    "https://api.example.test/api?token=secret",
    "not-a-url",
  ]) {
    assert.throws(() => resolveBackendApiUrl(url, "production"), (error) => {
      assert.doesNotMatch(error.message, /secret/);
      return true;
    });
  }
});
