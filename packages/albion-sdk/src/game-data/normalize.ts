import { z } from "zod";
import {
  type Category,
  type ItemDefinition,
  formattedSchema,
  itemFamilySchema,
  itemsSchema,
  localizationSchema,
  spellSchema,
} from "./schemas.js";
import {
  CatalogError,
  type CatalogCategory,
  type CatalogDiagnostic,
  type CatalogItem,
  type CatalogItemSkill,
  type LocalizedName,
  type NormalizedCatalog,
  type SourceFilePath,
  type SourceSnapshot,
  type SupportedLocale,
  isRevision,
  REFERENCE_HASHES,
  REFERENCE_REVISION,
  sha256,
  SOURCE,
  SOURCE_PATHS,
} from "./types.js";

const ITEM_PATH = "items.json";
const SPELL_PATH = "spells.json";
const NAME_PATH = "localization.json";
const FORMATTED_PATH = "formatted/items.json";

function invalid(path: SourceFilePath, reason: string): never {
  throw new CatalogError("INVALID_SNAPSHOT", path + ": " + reason);
}

function parseFile<T>(
  document: unknown,
  schema: z.ZodType<T>,
  path: SourceFilePath,
): T {
  const result = schema.safeParse(document);
  if (!result.success) {
    const issue = result.error.issues[0];
    invalid(path, issue.path.join(".") + ": " + issue.message);
  }
  return result.data;
}

function readDocuments(snapshot: SourceSnapshot): Map<SourceFilePath, unknown> {
  const documents = new Map<SourceFilePath, unknown>();
  if (snapshot.source !== SOURCE || !isRevision(snapshot.revision)) {
    invalid(FORMATTED_PATH, "Invalid source or revision");
  }
  for (const file of snapshot.files) {
    if (!SOURCE_PATHS.includes(file.path) || documents.has(file.path)) {
      invalid(file.path, "Unexpected or repeated source path");
    }
    const hash = sha256(file.bytes);
    if (
      hash !== file.sha256 ||
      (snapshot.revision === REFERENCE_REVISION &&
        hash !== REFERENCE_HASHES[file.path])
    ) {
      invalid(file.path, "Invalid source hash");
    }
    try {
      documents.set(
        file.path,
        JSON.parse(
          new TextDecoder("utf-8", {
            fatal: true,
          }).decode(file.bytes),
        ),
      );
    } catch {
      invalid(file.path, "Invalid UTF-8 or JSON");
    }
  }
  for (const path of SOURCE_PATHS) {
    if (!documents.has(path)) invalid(path, "Missing source file");
  }
  return documents;
}

function byKey<T>(values: Iterable<T>, key: (entry: T) => string): T[] {
  return Array.from(values).sort((a, b) => {
    const left = key(a);
    const right = key(b);
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

type Warn = (code: string, entity: string, path: SourceFilePath) => void;

function isSupportedLocale(locale: string): locale is SupportedLocale {
  return locale === "EN-US" || locale === "ES-ES";
}

function localizations(document: unknown) {
  const data = parseFile(document, localizationSchema, NAME_PATH);
  if (!data.tmx.body.tu.length)
    invalid(NAME_PATH, "Empty localization entries");
  const index = new Map<string, Map<SupportedLocale, Set<string>>>();
  for (const entry of data.tmx.body.tu) {
    const key = entry["@tuid"];
    const names = index.get(key) ?? new Map<SupportedLocale, Set<string>>();
    for (const translation of entry.tuv ?? []) {
      if (typeof translation.seg !== "string" || !translation.seg.trim())
        continue;
      const locale = translation["@xml:lang"];
      if (!isSupportedLocale(locale)) continue;
      const values = names.get(locale) ?? new Set<string>();
      values.add(translation.seg);
      names.set(locale, values);
    }
    index.set(key, names);
  }
  return index;
}

function resolveNames(
  index: ReturnType<typeof localizations>,
  keys: string[],
  entity: string,
  warn: Warn,
): LocalizedName[] {
  const candidates = new Map<SupportedLocale, Set<string>>();
  for (const key of keys) {
    for (const [locale, names] of index.get(key) ?? []) {
      const values = candidates.get(locale) ?? new Set<string>();
      for (const name of names) values.add(name);
      candidates.set(locale, values);
    }
  }
  const names: LocalizedName[] = [];
  for (const [locale, values] of candidates) {
    if (values.size === 1) {
      names.push({ locale, name: Array.from(values)[0] });
    } else {
      warn("AMBIGUOUS_NAME", entity + ":" + locale, NAME_PATH);
    }
  }
  if (!names.length) warn("MISSING_NAME", entity, NAME_PATH);
  return byKey(names, (name) => name.locale);
}

function collectCategories(
  nodes: Category[],
  index: ReturnType<typeof localizations>,
  warn: Warn,
) {
  if (!nodes.length) invalid(ITEM_PATH, "Empty category definitions");
  const categories = new Map<string, CatalogCategory>();
  function visit(children: Category[], parentCode: string | null) {
    for (const [sortOrder, node] of children.entries()) {
      const id = node["@id"];
      const code = parentCode ? parentCode + "/" + id : id;
      if (categories.has(code))
        invalid(ITEM_PATH, "Duplicate category " + code);
      const prefix = parentCode
        ? "@MARKETPLACEGUI_ROLLOUT_SHOPSUBCATEGORY_"
        : "@MARKETPLACEGUI_ROLLOUT_SHOPCATEGORY_";
      const value = node["@value"];
      const keys = value?.startsWith("@MARKETPLACEGUI_ROLLOUT_SHOP")
        ? [value]
        : [
            prefix + id.toUpperCase(),
            ...(value && !/^\d+$/.test(value)
              ? [prefix + value.toUpperCase()]
              : []),
          ];
      categories.set(code, {
        code,
        parentCode,
        sortOrder,
        names: resolveNames(index, keys, code, warn),
      });
      visit(
        [
          ...(node.shopsubcategory ?? []),
          ...(node.shopsubcategory2 ?? []),
          ...(node.shopsubcategory3 ?? []),
        ],
        code,
      );
    }
  }
  visit(nodes, null);
  return categories;
}

function collectDefinitions(items: z.output<typeof itemsSchema>["items"]) {
  const definitions = new Map<string, ItemDefinition>();
  for (const [family, content] of Object.entries(items)) {
    if (family.startsWith("@") || family === "shopcategories") continue;
    const parsed = parseFile(content, itemFamilySchema, ITEM_PATH);
    for (const item of parsed) {
      const id = item["@uniquename"];
      if (definitions.has(id))
        invalid(ITEM_PATH, "Duplicate item definition " + id);
      const levels = new Set<number>();
      for (const variant of item.enchantments?.enchantment ?? []) {
        const level = variant["@enchantmentlevel"];
        if (levels.has(level)) invalid(ITEM_PATH, "Duplicate level for " + id);
        levels.add(level);
      }
      definitions.set(id, item);
    }
  }
  if (!definitions.size) invalid(ITEM_PATH, "Empty item definitions");
  return definitions;
}

function collectSkillDefinitions(document: unknown): Set<string> {
  const { spells } = parseFile(document, spellSchema, SPELL_PATH);
  const identities = new Map<string, string>();
  for (const [family, entries] of Object.entries(spells)) {
    for (const spell of entries ?? []) {
      const id = spell["@uniquename"];
      const definition = family + JSON.stringify(spell);
      const previous = identities.get(id);
      if (previous !== undefined && previous !== definition) {
        invalid(SPELL_PATH, "Contradictory skill definition " + id);
      }
      identities.set(id, definition);
    }
  }
  if (!identities.size) invalid(SPELL_PATH, "Empty skill definitions");
  return new Set(identities.keys());
}

function categoryCode(
  item: Partial<ItemDefinition>,
  categories: Map<string, CatalogCategory>,
  uniqueName: string,
  warn: Warn,
): string | null {
  const parts = [
    item["@shopcategory"],
    item["@shopsubcategory1"],
    item["@shopsubcategory2"],
    item["@shopsubcategory3"],
  ];
  const last = parts.findLastIndex((part) => part !== undefined);
  if (last < 0) return null;
  const segments = parts.slice(0, last + 1);
  const code = segments.join("/");
  if (segments.includes(undefined) || !categories.has(code)) {
    warn("UNRESOLVED_CATEGORY", uniqueName, ITEM_PATH);
    return null;
  }
  return code;
}

function collectItemSkills(
  item: Partial<ItemDefinition>,
  knownSkills: Set<string>,
  uniqueName: string,
  warn: Warn,
): CatalogItemSkill[] {
  const skills = new Map<string, CatalogItemSkill>();
  function add(
    skillUniqueName: string,
    group: CatalogItemSkill["group"],
    sortOrder: number | null,
  ) {
    if (!knownSkills.has(skillUniqueName)) {
      warn("UNRESOLVED_SKILL", uniqueName + ":" + skillUniqueName, ITEM_PATH);
      return;
    }
    const key = skillUniqueName + "\u0000" + group;
    if (!skills.has(key))
      skills.set(key, { skillUniqueName, group, sortOrder });
  }
  for (const [sortOrder, spell] of (
    item.craftingspelllist?.craftspell ?? []
  ).entries()) {
    const slots = spell["@slots"];
    if (slots === undefined) {
      add(spell["@uniquename"], "passive", sortOrder);
    } else {
      for (const slot of slots.split(/[, ]+/)) {
        const group = ("active:" + slot) as CatalogItemSkill["group"];
        add(spell["@uniquename"], group, sortOrder);
      }
    }
  }
  if (item["@consumespell"]) add(item["@consumespell"], "consume", null);
  return byKey(
    skills.values(),
    (skill) => skill.skillUniqueName + "\u0000" + skill.group,
  );
}

function resolveItemAttributes(
  uniqueName: string,
  definitions: Map<string, ItemDefinition>,
  warn: Warn,
) {
  const match = /^(.*)@(\d+)$/.exec(uniqueName);
  const level = match ? Number(match[2]) : null;
  if (level !== null && (level < 1 || level > 4)) {
    invalid(ITEM_PATH, "Invalid variant level for " + uniqueName);
  }
  const exact = definitions.get(uniqueName);
  const base = match ? definitions.get(match[1]) : exact;
  const variant =
    level === null
      ? undefined
      : base?.enchantments?.enchantment.find(
          (entry) => entry["@enchantmentlevel"] === level,
        );
  if (!base && !exact) warn("MISSING_ITEM_DEFINITION", uniqueName, ITEM_PATH);
  if (
    level !== null &&
    exact?.["@enchantmentlevel"] !== undefined &&
    exact["@enchantmentlevel"] !== level
  ) {
    invalid(ITEM_PATH, "Contradictory enchantment for " + uniqueName);
  }
  const attributes = { ...base, ...variant, ...exact };
  const enchantmentLevel =
    level === null
      ? (exact?.["@enchantmentlevel"] ?? (exact?.enchantments ? 0 : null))
      : variant || exact?.["@enchantmentlevel"] === level
        ? level
        : null;
  if (level !== null && enchantmentLevel === null)
    warn("UNVERIFIED_ENCHANTMENT", uniqueName, ITEM_PATH);
  return { attributes, enchantmentLevel };
}

export function normalizeCatalog(snapshot: SourceSnapshot): NormalizedCatalog {
  const documents = readDocuments(snapshot);
  const diagnostics = new Map<string, CatalogDiagnostic>();
  const warn: Warn = (code, entity, path) => {
    const key = JSON.stringify([code, entity, path]);
    const entry = diagnostics.get(key);
    if (entry) entry.count++;
    else diagnostics.set(key, { code, entity, path, count: 1 });
  };
  const index = localizations(documents.get(NAME_PATH));
  const { items: rawItems } = parseFile(
    documents.get(ITEM_PATH),
    itemsSchema,
    ITEM_PATH,
  );
  const categories = collectCategories(
    rawItems.shopcategories.shopcategory,
    index,
    warn,
  );
  const definitions = collectDefinitions(rawItems);
  const knownSkills = collectSkillDefinitions(documents.get(SPELL_PATH));
  const formatted = parseFile(
    documents.get(FORMATTED_PATH),
    formattedSchema,
    FORMATTED_PATH,
  );
  const items = new Map<string, CatalogItem>();
  const formattedIds = new Set<string>();
  const slots = new Set<string>();
  const selectedSkills = new Set<string>();
  for (const item of formatted) {
    const uniqueName = item.UniqueName;
    if (formattedIds.has(uniqueName))
      invalid(FORMATTED_PATH, "Duplicate item " + uniqueName);
    formattedIds.add(uniqueName);
    const { attributes, enchantmentLevel } = resolveItemAttributes(
      uniqueName,
      definitions,
      warn,
    );
    const slotCode = attributes["@slottype"];
    if (!slotCode) continue;
    slots.add(slotCode);
    const itemSkills = collectItemSkills(
      attributes,
      knownSkills,
      uniqueName,
      warn,
    );
    for (const skill of itemSkills) selectedSkills.add(skill.skillUniqueName);
    const names = Object.entries(item.LocalizedNames ?? {}).flatMap(
      ([locale, name]) =>
        isSupportedLocale(locale) && name.trim() ? [{ locale, name }] : [],
    );
    items.set(uniqueName, {
      uniqueName,
      categoryCode: categoryCode(attributes, categories, uniqueName, warn),
      slotCode,
      tier: attributes["@tier"] ?? null,
      enchantmentLevel,
      names: byKey(names, (name) => name.locale),
      skills: itemSkills,
    });
  }
  if (!items.size) invalid(FORMATTED_PATH, "No equippable objects");
  const skills = byKey(selectedSkills, (id) => id).map((uniqueName) => ({
    uniqueName,
    names: resolveNames(
      index,
      ["@SPELLS_" + uniqueName, "@SPELLS_" + uniqueName + "_NAME"],
      uniqueName,
      warn,
    ),
  }));
  return {
    source: snapshot.source,
    revision: snapshot.revision,
    files: SOURCE_PATHS.map((path) => ({
      path,
      sha256: snapshot.files.find((file) => file.path === path)!.sha256,
    })),
    categories: byKey(categories.values(), (category) => category.code),
    slots: byKey(slots, (slot) => slot),
    items: byKey(items.values(), (item) => item.uniqueName),
    skills,
    diagnostics: byKey(diagnostics.values(), (entry) => JSON.stringify(entry)),
  };
}
