/** Bus d'événements minimal, RÉSERVÉ AUX TESTS — reproduit `Events.on`/
 * `.trigger` d'Obsidian (`workspace.on(...)`, `metadataCache.on(...)`)
 * juste assez pour déclencher manuellement "file-open"/"changed" dans les
 * tests et vérifier qu'un composant se désabonne bien à sa fermeture
 * (`ItemView.unload()` — voir tests/obsidian-runtime-stub.mjs, Component).
 * Le ref renvoyé par `on()` porte sa propre `unsubscribe()`, ce que
 * `registerEvent`/`unload` du stub appellent. */
export function createFakeEventBus() {
  const listeners = new Map();
  return {
    on(event, callback) {
      const arr = listeners.get(event) ?? [];
      arr.push(callback);
      listeners.set(event, arr);
      return {
        event,
        callback,
        unsubscribe: () => {
          const current = listeners.get(event) ?? [];
          const idx = current.indexOf(callback);
          if (idx !== -1) current.splice(idx, 1);
        },
      };
    },
    /** Attend les promesses éventuellement renvoyées par les écouteurs —
     * `CourrierPanelView` (Lot 7) renvoie désormais la promesse de
     * `render()` plutôt que de l'ignorer (`() => this.render()`, pas
     * `() => { void this.render(); }`), justement pour que ce déclenchement
     * de test puisse être attendu de façon fiable plutôt que deviné via un
     * délai arbitraire. */
    async trigger(event, ...args) {
      await Promise.all((listeners.get(event) ?? []).map((cb) => cb(...args)));
    },
    listenerCount(event) {
      return (listeners.get(event) ?? []).length;
    },
  };
}
