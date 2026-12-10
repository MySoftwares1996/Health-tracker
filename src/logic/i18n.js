/**
 * The app is in English only. These helpers keep the old translation calls working without loading any
 * translation tables: translate() returns the text as it is, and trf() fills in {name} places.
 */

export const LANGUAGES = [{ key: 'en', label: 'English' }];

export function setLanguage() { /* English only */ }
export const language = () => 'en';

/** The text unchanged (kept so older code that asks for a translation still works). */
export const translate = (s) => s;
export const tr = (s) => s;

/** A sentence with {name} places filled from `values`: trf('Delete "{name}"?', { name: 'Rent' }). A place with no value is left as it is. */
export function trf(template, values = {}) {
  return typeof template === 'string' ? template.replace(/\{(\w+)\}/g, (all, k) => (values[k] === undefined || values[k] === null ? all : String(values[k]))) : template;
}

export const trChildren = (children) => children;
