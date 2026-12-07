import type { OwnedNavigationItem } from "../../extensions/navigationRegistry";
import { isPageVisibleIn, type PageRouteId } from "../../stores/sidebarPreferences";

export function isNavigationItemVisible(item: OwnedNavigationItem, hiddenPages: ReadonlySet<string>): boolean {
  const visibilityKey = item.value.runtime.legacyVisibilityKey;
  return visibilityKey === undefined
    ? item.value.contribution.visibleByDefault
    : isPageVisibleIn(hiddenPages, visibilityKey as PageRouteId);
}

export function orderNavigation(items: readonly OwnedNavigationItem[], order: readonly string[]): OwnedNavigationItem[] {
  const positions = new Map(order.map((id, index) => [id, index]));
  return [...items].sort((left, right) =>
    (positions.get(left.contributionId) ?? Number.MAX_SAFE_INTEGER)
      - (positions.get(right.contributionId) ?? Number.MAX_SAFE_INTEGER));
}
