import { securiteRules } from "./securite.js";
import { mobileRules } from "./mobile.js";
import { googleRules } from "./google.js";
import { accessibiliteRules } from "./accessibilite.js";
import { confianceRules } from "./confiance.js";

export const ALL_RULES = [
  ...securiteRules,
  ...mobileRules,
  ...googleRules,
  ...accessibiliteRules,
  ...confianceRules,
];

export const RULE_IDS = ALL_RULES.map((rule) => rule.id);

export const RULES_BY_ID = Object.fromEntries(ALL_RULES.map((rule) => [rule.id, rule]));
