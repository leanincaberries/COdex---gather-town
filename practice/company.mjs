// A practice company: the platform's real rules and scheduler, with simulated agents where Hermes would be.
// It keeps everything in memory. It never reads a Hermes folder, a real company or a key, and calls no AI model.
import { Practice } from '../company/demo/actors.ts';
import { Company } from '../company/src/company.ts';
import { Db } from '../company/src/db.ts';
import { Dispatcher } from '../company/src/dispatcher.ts';

export function practiceCompany() {
  const company = new Company(new Db(':memory:')), runtime = new Practice(); runtime.co = company;
  return { company, runtime, dispatcher: new Dispatcher(company, runtime, { tickMs: 200 }) };
}
