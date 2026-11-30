// =============================================================================
// a086-leer.test.mjs — A-086 Teil 4: G5a-30 (keine leere Checkliste anlegen)
// und G5a-32 (Detail ohne Punkte: Leerzustand, kein Fortschrittsbalken).
// Gleiches Geruest wie wwElement.test.mjs (Script-Block als ESM, Fake-this).
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const sfc = readFileSync(join(here, "..", "src", "wwElement.vue"), "utf8");
const scriptSrc = sfc.slice(sfc.indexOf("<script>") + "<script>".length, sfc.indexOf("\n</script>"));
const template = sfc.slice(0, sfc.indexOf("<script>"));
const dir = mkdtempSync(join(tmpdir(), "chk-a086-"));
const modPath = join(dir, "wwElement.options.mjs");
writeFileSync(modPath, scriptSrc, "utf8");
const options = (await import(pathToFileURL(modPath).href)).default;

function makeVm() {
  const vm = {
    ...options.data(),
    content: { authToken: "jwt-1234567890", apiKey: "anon-key", supabaseUrl: "https://db.example.co" },
    uid: "test",
    emitted: [],
    $emit(name, payload) { this.emitted.push({ name, payload }); },
    $nextTick(fn) { if (fn) fn(); return Promise.resolve(); },
    $el: { querySelector: () => null },
  };
  for (const [name, fn] of Object.entries(options.computed)) {
    Object.defineProperty(vm, name, { get: () => fn.call(vm), configurable: true });
  }
  for (const [name, fn] of Object.entries(options.methods)) vm[name] = fn.bind(vm);
  return vm;
}

function vmMitPerson() {
  const vm = makeVm();
  vm.employees = [{ id: "e1", firstname: "Anna", lastname: "Muster" }];
  vm.form = { employee_id: "e1", employee_name: "", start_date: "" };
  vm.view = "create";
  vm.templateItems = [{ id: 1, category: "Vor dem Start", title: "Vertrag", sort_order: 1 }];
  vm.selectedTemplateIds = new Set([1]);
  return vm;
}

test("G5a-30: ohne ausgewählten Punkt ist «Checkliste anlegen» gesperrt", () => {
  const vm = vmMitPerson();
  assert.equal(vm.kannAnlegen, true, "mit Person und Punkt geht es");
  vm.selectedTemplateIds = new Set();
  assert.equal(vm.kannAnlegen, false, "ohne Punkt gesperrt");
});

test("G5a-30: bei Vorlagen-Fehler ist «Checkliste anlegen» gesperrt", () => {
  const vm = vmMitPerson();
  vm.templateError = "Die Vorlagen konnten nicht geladen werden. Versuche es nochmals.";
  assert.equal(vm.kannAnlegen, false);
});

test("G5a-30: auch ein direkter Aufruf legt ohne Punkt nichts an", async () => {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => { const method = opts.method || "GET"; calls.push({ url: String(url), method }); const body = method === "POST" ? [{ id: "c1" }] : []; return { ok: true, status: method === "POST" ? 201 : 200, json: async () => body }; };
  const vm = vmMitPerson();
  vm.selectedTemplateIds = new Set();
  await vm.createChecklist();
  assert.equal(calls.filter((c) => c.method === "POST").length, 0, "kein POST ohne Punkt");
  assert.equal(vm.emitted.filter((e) => e.payload && e.payload.name === "created").length, 0);
});

test("G5a-30: Hinweis «Wähl mindestens einen Punkt aus.» steht im Formular", () => {
  assert.ok(template.includes("Wähl mindestens einen Punkt aus."));
  const vm = vmMitPerson();
  vm.selectedTemplateIds = new Set();
  assert.equal(vm.keinPunktGewaehlt, true);
  vm.selectedTemplateIds = new Set([1]);
  assert.equal(vm.keinPunktGewaehlt, false);
});

test("G5a-32: Detail ohne Punkte zeigt Leerzustand und keinen Fortschrittsbalken", () => {
  assert.ok(template.includes("In dieser Checkliste sind noch keine Punkte."));
  const fortschritt = template.indexOf("<!-- Fortschritt -->");
  const block = template.slice(fortschritt, template.indexOf("</header>", fortschritt));
  assert.match(block, /v-if="detailStats\.total > 0"/, "Fortschritt nur bei total > 0");
});
