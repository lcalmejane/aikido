import { a } from './a.mjs';
const plugin = await import(`./plugins/${process.env.P}.mjs`);
export default a;
