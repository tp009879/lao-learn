// Loads the course from disk, for the Node tests.
import { readFile } from 'node:fs/promises';
import { loadCourse } from '../app/js/course.js';

const base = new URL('../app/content/', import.meta.url).href;
export const load = () => loadCourse(base, async (u) => JSON.parse(await readFile(new URL(u), 'utf8')));

export class Report {
  constructor(name) { this.name = name; this.bad = new Map(); this.n = 0; }
  ok(cond, msg) { this.n++; if (!cond) this.bad.set(msg, (this.bad.get(msg) || 0) + 1); }
  end() {
    if (!this.bad.size) { console.log(`PASS ${this.name}: ${this.n.toLocaleString('en')} checks`); return; }
    console.log(`FAIL ${this.name}: ${this.bad.size} different problems in ${this.n.toLocaleString('en')} checks`);
    for (const [m, k] of [...this.bad].slice(0, 400)) console.log(`  ${k} x ${m}`);
    process.exitCode = 1;
  }
}
