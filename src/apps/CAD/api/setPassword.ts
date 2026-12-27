import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

import { MIN_PASSWORD_LENGTH, setPassword } from './auth/password';

const readline = createInterface({
  input: stdin,
  // What is typed is not displayed
  output: new Writable({ write: (_chunk, _encoding, done) => done() }),
  terminal: true,
});

async function ask(question: string): Promise<string> {
  stdout.write(question);
  const answer = await readline.question('');
  stdout.write('\n');
  return answer;
}

const password = await ask('New password of the CAD app: ');

if (password.length < MIN_PASSWORD_LENGTH) {
  console.error(`It needs at least ${MIN_PASSWORD_LENGTH} characters.`);
  process.exitCode = 1;
} else if ((await ask('Once more: ')) !== password) {
  console.error('They are not the same.');
  process.exitCode = 1;
} else {
  await setPassword(password);
  console.log('The password is changed, and every computer is signed out.');
}
readline.close();
