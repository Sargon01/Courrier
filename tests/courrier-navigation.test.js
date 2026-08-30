import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { courrierMainViewType, renderCourrierNavigation } = await import(modulePath("src/views/courrier-navigation.js"));
const { FakeElement, buttonsOf } = await import("./helpers/fake-dom.js");

for (const active of ["registre", "kanban", "contacts"]) {
  test(`navigation Courrier : ${active} est actif`, () => {
    const root = new FakeElement();
    const targets = [];
    const navigation = renderCourrierNavigation(root, { active, onNavigate: (target) => targets.push(target) });
    const buttons = buttonsOf(navigation);

    assert.equal(navigation.attributes.role, "navigation");
    assert.equal(navigation.attributes["aria-label"], "Navigation Courrier");
    assert.deepEqual(buttons.map((button) => button.text), ["Registre", "Kanban", "Contacts"]);
    assert.equal(buttons.filter((button) => button.classes.has("is-active")).length, 1);
    assert.equal(buttons.find((button) => button.classes.has("is-active")).text.toLowerCase(), active);
    assert.equal(buttons.find((button) => button.classes.has("is-active")).attributes["aria-current"], "page");
    assert.equal(buttons.filter((button) => button.attributes["aria-current"] === undefined).length, 2);

    buttons[1].events.get("click")();
    buttons[2].events.get("click")();
    assert.deepEqual(targets, ["kanban", "contacts"]);
  });
}

test("courrierMainViewType : associe chaque mode à son type de vue stable", () => {
  assert.equal(courrierMainViewType("registre"), "courrier-registre-view");
  assert.equal(courrierMainViewType("kanban"), "courrier-kanban-view");
  assert.equal(courrierMainViewType("contacts"), "courrier-contacts-view");
});
