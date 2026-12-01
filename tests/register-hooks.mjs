/** Registers the CSS stub loader so ESM tests can import the real entry point. */
import { register } from 'node:module';
register('./css-stub-hook.mjs', import.meta.url);
