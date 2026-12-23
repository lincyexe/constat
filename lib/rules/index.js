import { securityRules } from "./security.js";
import { mobileRules } from "./mobile.js";
import { searchRules } from "./search.js";
import { accessibilityRules } from "./accessibility.js";
import { trustRules } from "./trust.js";

export const ALL_RULES = [
  ...securityRules,
  ...mobileRules,
  ...searchRules,
  ...accessibilityRules,
  ...trustRules,
];

export const RULE_IDS = ALL_RULES.map((rule) => rule.id);

export const RULES_BY_ID = Object.fromEntries(ALL_RULES.map((rule) => [rule.id, rule]));
