export type AssetKind = "item" | "skill";

const MAX_ID_BYTES = 255;
const encoder = new TextEncoder();

export function assetKey(kind: AssetKind, uniqueName: string): string {
  if (kind !== "item" && kind !== "skill")
    throw new TypeError("Invalid asset kind");
  if (typeof uniqueName !== "string")
    throw new TypeError("Invalid asset identifier");
  const bytes = encoder.encode(uniqueName);
  if (
    /[\ud800-\udfff]/u.test(uniqueName) ||
    bytes.length > MAX_ID_BYTES ||
    bytes.some((byte) => byte <= 31 || byte === 127) ||
    uniqueName.includes("/") ||
    uniqueName.includes("\\") ||
    /^ *$/.test(uniqueName) ||
    uniqueName === "." ||
    uniqueName === ".."
  ) {
    throw new TypeError("Invalid asset identifier");
  }
  const segment = encodeURIComponent(uniqueName).replace(
    /[!'()*]/g,
    (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `albion/v1/${kind === "item" ? "items" : "skills"}/${segment}.png`;
}
