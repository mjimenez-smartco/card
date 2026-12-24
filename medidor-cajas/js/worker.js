import { handle } from './engine.js';
self.onmessage = e => { try { handle(e.data, (m, t) => self.postMessage(m, t || [])); } catch (x) { self.postMessage({ type: 'error', code: 'crash', detail: String(x) }); } };
self.postMessage({ type: 'ready' });
