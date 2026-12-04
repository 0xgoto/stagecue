import { decodeDemo } from './cues.js';

export const maxDemoName = 80;

export function decodeLibrary(value) {
  if (value?.version !== 1 || !Array.isArray(value.demos) || !value.demos.length)
    throw Error('The demo list has an unsupported format.');
  const ids = new Set();
  const names = new Set();
  const demos = value.demos.map(demo => {
    const name = typeof demo?.name === 'string' ? demo.name.trim() : '';
    if (!demo?.id || typeof demo.id !== 'string' || ids.has(demo.id) ||
        !name || name.length > maxDemoName || names.has(name.toLowerCase()))
      throw Error('Saved demos need unique IDs and names.');
    decodeDemo(demo.data);
    ids.add(demo.id);
    names.add(name.toLowerCase());
    return { id: demo.id, name, data: demo.data };
  });
  return { version: 1, activeDemoId: ids.has(value.activeDemoId) ? value.activeDemoId : demos[0].id, demos };
}

export function hasDemoName(demos, name, exceptId) {
  return demos.some(demo => demo.id !== exceptId && demo.name.toLowerCase() === name.toLowerCase());
}

export function availableDemoName(demos, preferred) {
  const base = preferred.trim().slice(0, maxDemoName) || 'Untitled demo';
  let name = base;
  for (let number = 2; hasDemoName(demos, name); number++) {
    const suffix = ' (' + number + ')';
    name = base.slice(0, maxDemoName - suffix.length) + suffix;
  }
  return name;
}
