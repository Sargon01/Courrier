export type CourrierMainView = "registre" | "kanban" | "contacts";

export interface CourrierNavigationOptions {
  active: CourrierMainView;
  onNavigate: (target: CourrierMainView) => void;
}

export function courrierMainViewType(target: CourrierMainView): string {
  if (target === "registre") return "courrier-registre-view";
  if (target === "kanban") return "courrier-kanban-view";
  return "courrier-contacts-view";
}

const NAV_ITEMS: readonly { target: CourrierMainView; label: string }[] = [
  { target: "registre", label: "Registre" },
  { target: "kanban", label: "Kanban" },
  { target: "contacts", label: "Contacts" },
];

export function renderCourrierNavigation(
  container: HTMLElement,
  options: CourrierNavigationOptions,
): HTMLElement {
  const navigation = container.createDiv({ cls: "courrier-main-nav" });
  navigation.setAttr("role", "navigation");
  navigation.setAttr("aria-label", "Navigation Courrier");

  for (const item of NAV_ITEMS) {
    const button = navigation.createEl("button", {
      cls: `courrier-main-nav-btn${item.target === options.active ? " is-active" : ""}`,
      text: item.label,
      attr: {
        type: "button",
        ...(item.target === options.active ? { "aria-current": "page" } : {}),
      },
    });
    button.addEventListener("click", () => options.onNavigate(item.target));
  }

  return navigation;
}
