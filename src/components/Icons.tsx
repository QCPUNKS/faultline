import type { ConditionState } from "../domain/types";

interface IconProps {
  className?: string;
  size?: number;
}

export function EntitySvgIcon({
  kind,
  category,
  className = "fl-ic",
}: {
  kind: "property" | "building" | "unit" | "common_area" | "room" | "group" | "instance" | "overflow";
  category?: string;
  className?: string;
}) {
  if (kind === "group" || kind === "instance") {
    return <CategorySvgIcon category={category ?? "custom"} className={className} />;
  }
  switch (kind) {
    case "property":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 17V7l7-4 7 4v10M7 17v-5h6v5" />
        </svg>
      );
    case "building":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M4 17V4h12v13M8 7h1m2 0h1M8 10h1m2 0h1M8 13h4v4H8z" />
        </svg>
      );
    case "common_area":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 10h14M10 3v14M5 5h10v10H5z" />
        </svg>
      );
    case "room":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M4 4h12v12H4zM10 4v6h6" />
        </svg>
      );
    case "overflow":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="5" cy="10" r="1.4" />
          <circle cx="10" cy="10" r="1.4" />
          <circle cx="15" cy="10" r="1.4" />
        </svg>
      );
    default:
      // unit
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M4 17V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v12M8 17v-5h4v5M7 8h6" />
        </svg>
      );
  }
}

export function CategorySvgIcon({
  category,
  className = "fl-ic",
}: {
  category: string;
  className?: string;
}) {
  switch (category.toLowerCase()) {
    case "electrical":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M11 2 4.5 11H10l-1 7 6.5-9H10l1-7z" />
        </svg>
      );
    case "lighting":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 3a4.5 4.5 0 0 0-2.8 8c.6.5.8 1 .8 1.8V14h4v-1.2c0-.8.2-1.3.8-1.8A4.5 4.5 0 0 0 10 3zM8 16.5h4" />
        </svg>
      );
    case "plumbing":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 3c-2.5 3.6-5 6.3-5 9a5 5 0 0 0 10 0c0-2.7-2.5-5.4-5-9z" />
        </svg>
      );
    case "appliances":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <rect x="4" y="3" width="12" height="14" rx="1.5" />
          <path d="M4 7.5h12M7.5 5.2h.01M10 5.2h.01M12.5 5.2h.01" />
        </svg>
      );
    case "hvac":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <rect x="3" y="5" width="14" height="6" rx="1.5" />
          <path d="M6 14.5c1 1 2 1 3 0s2-1 3 0 2 1 2 0M6 8h8" />
        </svg>
      );
    case "doors_hardware":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <rect x="5" y="9" width="10" height="8" rx="1.5" />
          <path d="M7.5 9V6.5a2.5 2.5 0 0 1 5 0V9" />
        </svg>
      );
    case "windows":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <rect x="3.5" y="3.5" width="13" height="13" rx="1" />
          <path d="M10 3.5v13M3.5 10h13" />
        </svg>
      );
    case "interior":
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 15h14M4 15V7l6-3 6 3v8M8 11h4" />
        </svg>
      );
    default:
      return (
        <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
          <path d="m10 3 7 7-7 7-7-7 7-7z" />
        </svg>
      );
  }
}

export function SearchIcon({ className = "fl-ic" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.2 13.2 3.3 3.3" />
    </svg>
  );
}

export function BedIcon({ className = "fl-ic fl-ic--lg" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 16V7m0 5h14v4M3 10h6a2 2 0 0 1 2 2M17 12v-1a2 2 0 0 0-2-2h-4" />
    </svg>
  );
}

export function BathIcon({ className = "fl-ic fl-ic--lg" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 11h14v2a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-2zM5 11V6a2 2 0 0 1 4 0" />
    </svg>
  );
}

export function IssueIcon({ className = "fl-ic fl-ic--lg" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3 2.5 16.5h15L10 3zM10 8.5v3.5m0 2.5h.01" />
    </svg>
  );
}

export function conditionGlyph(cond: ConditionState): string {
  switch (cond) {
    case "good":
      return "●";
    case "needs_attention":
      return "◆";
    case "faulty":
      return "▲";
    case "out_of_service":
      return "⊘";
    default:
      return "?";
  }
}

export function conditionTokenVars(cond: ConditionState): { color: string; soft: string } {
  switch (cond) {
    case "good":
      return { color: "var(--fl-ok)", soft: "var(--fl-ok-soft)" };
    case "needs_attention":
      return { color: "var(--fl-warn)", soft: "var(--fl-warn-soft)" };
    case "faulty":
    case "out_of_service":
      return { color: "var(--fl-danger)", soft: "var(--fl-danger-soft)" };
    default:
      return { color: "var(--fl-neutral)", soft: "var(--fl-neutral-soft)" };
  }
}


// Note I need to make more icons for a few more azction buttons and troubleshooting icons.
const fixtureCategories: Record<string, string> = {
  lighting: "light", plumbing: "plumbing", doors_hardware: "door", windows: "window", appliances: "appliance",
};

export function FixtureIcon({ category, functionalType }: { category: string; functionalType: string }) {
  let icon = fixtureCategories[category];
  if (functionalType.includes("outlet")) icon = "outlet";
  else if (functionalType.includes("fan")) icon = "fan";
  else if (functionalType === "smoke_co_alarm") icon = "detector";
  if (!icon) return <CategorySvgIcon category={category} />;
  return <span className="fl-fixture-icon" aria-hidden="true"
    style={{ "--fixture-image": `url("/icons/fixtures/${icon}.png")` } as React.CSSProperties} />;
}
