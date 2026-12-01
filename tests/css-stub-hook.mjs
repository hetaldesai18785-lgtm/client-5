/** Node loader hook: let ESM tests import the real entry point without choking on `import './style.css'`. */
export async function resolve(specifier, context, next) {
  if (specifier.endsWith('.css')) return { url: 'stub:css', shortCircuit: true, format: 'module' };
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url === 'stub:css') return { format: 'module', source: 'export default {}', shortCircuit: true };
  return next(url, context);
}
