import { parse as parseYaml } from 'yaml';

export type Glossary = {
  doNotTranslate: string[];
  terms: Record<string, Record<string, string>>;
};

export function parseGlossary(serialized: string): Glossary {
  const raw: unknown = parseYaml(serialized) ?? {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('Glossary must be a YAML object');
  }
  const value = raw as Record<string, unknown>;
  const doNotTranslate = value.do_not_translate;
  const terms = value.terms;
  if (doNotTranslate !== undefined && (!Array.isArray(doNotTranslate) || doNotTranslate.some((term) => typeof term !== 'string'))) {
    throw new Error('Glossary do_not_translate must be a string array');
  }
  if (terms !== undefined && (typeof terms !== 'object' || terms === null || Array.isArray(terms))) {
    throw new Error('Glossary terms must be an object');
  }
  const normalizedTerms: Record<string, Record<string, string>> = {};
  for (const [language, mapping] of Object.entries((terms as Record<string, unknown> | undefined) ?? {})) {
    if (typeof mapping !== 'object' || mapping === null || Array.isArray(mapping)) {
      throw new Error(`Glossary terms for ${language} must be an object`);
    }
    normalizedTerms[language] = {};
    for (const [source, target] of Object.entries(mapping)) {
      if (typeof target !== 'string') {
        throw new Error(`Glossary target for ${language}/${source} must be a string`);
      }
      normalizedTerms[language][source] = target;
    }
  }
  return {
    doNotTranslate: (doNotTranslate as string[] | undefined) ?? [],
    terms: normalizedTerms,
  };
}

export function renderGlossaryInstruction(glossary: Glossary, language: string): string {
  const lines = ['Glossary constraints', 'Keep these terms unchanged:'];
  for (const term of glossary.doNotTranslate) {
    lines.push(`- ${term}`);
  }
  const mappings = glossary.terms[language] ?? {};
  if (Object.keys(mappings).length > 0) {
    lines.push(`Use these ${language} translations:`);
    for (const [source, target] of Object.entries(mappings)) {
      lines.push(`- ${source} => ${target}`);
    }
  }
  return lines.join('\n');
}
