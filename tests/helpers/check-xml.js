/** Vérificateur XML minimal, RÉSERVÉ AUX TESTS — pas d'ajout de dépendance
 * pour parser du XML (ni Node ni ce projet n'en fournit un). Vérifie
 * l'équilibrage des balises par une pile (chaque balise ouvrante doit être
 * refermée dans le bon ordre, les balises auto-fermantes ne poussent
 * rien), sans validation de schéma — suffisant pour prouver qu'un
 * `word/document.xml` généré est "bien formé" au sens XML (pas de balise
 * orpheline, pas de fermeture désordonnée). Lève une erreur descriptive au
 * premier déséquilibre trouvé plutôt que de renvoyer un booléen. */
export function assertWellFormedXml(xml, label = "document") {
  const tagPattern = /<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[^<>]*?)?)(\/?)>/g;
  const stack = [];
  let match;
  let count = 0;
  while ((match = tagPattern.exec(xml)) !== null) {
    const [, closing, name, , selfClosing] = match;
    count++;
    if (closing) {
      const top = stack.pop();
      if (top !== name) {
        throw new Error(`${label} : fermeture inattendue </${name}> (attendu </${top ?? "??"}>) à l'offset ${match.index}`);
      }
    } else if (!selfClosing) {
      stack.push(name);
    }
  }
  if (stack.length > 0) {
    throw new Error(`${label} : ${stack.length} balise(s) jamais refermée(s) : ${stack.join(", ")}`);
  }
  if (count === 0) {
    throw new Error(`${label} : aucune balise trouvée — probablement pas du XML`);
  }
  return true;
}
