// Rules for the JSON samples in the handbook. No dependencies.
//
// Each function returns an array of problem strings (empty = valid).

const BLOCK_NAME = /^[a-z][a-z0-9-]*\/[a-z][a-z0-9-]*$/;
const ATTRIBUTE_TYPES = new Set(['null', 'boolean', 'object', 'array', 'string', 'integer', 'number']);
const ASSET_KEYS = ['editorScript', 'script', 'viewScript', 'viewScriptModule', 'editorStyle', 'style', 'viewStyle', 'render'];
const SLUG = /^[a-z0-9-]+$/;

/** Decides what kind of WordPress JSON a parsed sample is, from its keys. */
export function kindOf(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'other';
  if (typeof data.$schema === 'string' && data.$schema.includes('block.json')) return 'block.json';
  if ('apiVersion' in data && 'name' in data) return 'block.json';
  if (typeof data.$schema === 'string' && data.$schema.includes('theme.json')) return 'theme.json';
  if ('version' in data && ('settings' in data || 'styles' in data)) return 'theme.json';
  if ('core' in data || 'plugins' in data || 'phpVersion' in data) return 'wp-env';
  return 'other';
}

function listAssets(value) {
  return (Array.isArray(value) ? value : [value]).filter((item) => typeof item === 'string');
}

/** Checks a block.json object against the rules this handbook teaches. */
export function checkBlockJson(data) {
  const problems = [];
  if (data.apiVersion !== 3) problems.push(`apiVersion must be 3 (got ${JSON.stringify(data.apiVersion)})`);
  if (typeof data.name !== 'string' || !BLOCK_NAME.test(data.name)) problems.push(`name "${data.name}" must look like "namespace/block-name"`);
  if (typeof data.title !== 'string' || !data.title.trim()) problems.push('title is required');
  if (typeof data.textdomain !== 'string' || !data.textdomain) problems.push('textdomain is required');

  for (const [key, attribute] of Object.entries(data.attributes ?? {})) {
    const types = Array.isArray(attribute?.type) ? attribute.type : [attribute?.type];
    if (!attribute?.enum && !types.every((type) => ATTRIBUTE_TYPES.has(type))) {
      problems.push(`attribute "${key}" has an invalid type ${JSON.stringify(attribute?.type)}`);
    }
  }

  for (const key of ASSET_KEYS) {
    for (const asset of listAssets(data[key])) {
      if (asset.startsWith('file:') && !asset.startsWith('file:./')) problems.push(`${key} "${asset}" must start with "file:./"`);
    }
  }

  if (data.render && !String(data.render).endsWith('.php')) problems.push('render must point to a .php file');
  if (data.supports?.interactivity && !data.viewScriptModule) {
    problems.push('blocks with supports.interactivity need a viewScriptModule');
  }
  return problems;
}

/** Checks a theme.json (or style variation) object. */
export function checkThemeJson(data) {
  const problems = [];
  if (data.version !== 3) problems.push(`version must be 3 (got ${JSON.stringify(data.version)})`);

  const presetLists = [
    ['settings.color.palette', data.settings?.color?.palette, 'color'],
    ['settings.typography.fontSizes', data.settings?.typography?.fontSizes, 'size'],
    ['settings.typography.fontFamilies', data.settings?.typography?.fontFamilies, 'fontFamily'],
    ['settings.spacing.spacingSizes', data.settings?.spacing?.spacingSizes, 'size'],
  ];
  for (const [path, list, valueKey] of presetLists) {
    if (list === undefined) continue;
    if (!Array.isArray(list)) {
      problems.push(`${path} must be an array`);
      continue;
    }
    const seen = new Set();
    list.forEach((preset, i) => {
      if (!preset?.slug || !SLUG.test(preset.slug)) problems.push(`${path}[${i}] needs a lowercase slug`);
      if (!preset?.name) problems.push(`${path}[${i}] needs a name`);
      if (!preset?.[valueKey]) problems.push(`${path}[${i}] needs "${valueKey}"`);
      if (seen.has(preset?.slug)) problems.push(`${path} repeats the slug "${preset.slug}"`);
      seen.add(preset?.slug);
    });
  }

  for (const color of data.settings?.color?.palette ?? []) {
    if (typeof color?.color === 'string' && color.color.startsWith('#') && !/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color.color)) {
      problems.push(`palette color "${color.slug}" has an invalid hex value ${color.color}`);
    }
  }

  // Every var(--wp--preset--...) reference must point to a preset defined in this file,
  // unless the file is a variation that relies on the parent theme.json.
  if (!data.blockTypes && !data.title) {
    const defined = new Map([
      ['color', new Set((data.settings?.color?.palette ?? []).map((p) => p.slug))],
      ['font-size', new Set((data.settings?.typography?.fontSizes ?? []).map((p) => p.slug))],
      ['font-family', new Set((data.settings?.typography?.fontFamilies ?? []).map((p) => p.slug))],
      ['spacing', new Set((data.settings?.spacing?.spacingSizes ?? []).map((p) => p.slug))],
    ]);
    const text = JSON.stringify(data.styles ?? {});
    for (const match of text.matchAll(/var\(--wp--preset--([a-z-]+?)--([a-z0-9-]+)\)/g)) {
      const [, type, slug] = match;
      if (defined.has(type) && !defined.get(type).has(slug)) problems.push(`styles reference undefined ${type} preset "${slug}"`);
    }
  }

  for (const part of data.templateParts ?? []) {
    if (!part.name || !part.area) problems.push('every templateParts entry needs a name and an area');
  }
  for (const template of data.customTemplates ?? []) {
    if (!template.name || !template.title) problems.push('every customTemplates entry needs a name and a title');
  }
  if (data.blockTypes) {
    if (!Array.isArray(data.blockTypes) || !data.blockTypes.every((name) => BLOCK_NAME.test(name))) {
      problems.push('blockTypes must be an array of block names');
    }
    if (!data.title) problems.push('section styles need a title');
  }
  return problems;
}

/** Parses a JSON sample and applies the rules for its kind. */
export function checkJsonSample(code) {
  let data;
  try {
    data = JSON.parse(code);
  } catch (error) {
    return { kind: 'invalid', problems: [`invalid JSON: ${error.message}`] };
  }
  const kind = kindOf(data);
  if (kind === 'block.json') return { kind, problems: checkBlockJson(data) };
  if (kind === 'theme.json') return { kind, problems: checkThemeJson(data) };
  return { kind, problems: [] };
}
