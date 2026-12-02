const pluralRules = new Intl.PluralRules("pl");

type PolishPluralForms = Record<"one" | "few" | "many" | "other", string>;

export function pluralizePl(count: number, forms: PolishPluralForms): string {
  const category = pluralRules.select(count) as keyof PolishPluralForms;
  return forms[category];
}
