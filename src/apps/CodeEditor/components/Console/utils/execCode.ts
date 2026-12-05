export function execCode(code: string): void {
  if (code.length > 0) {
    try {
      // Evaluating the user's code is the whole point of the console.
      // oxlint-disable-next-line no-eval
      console.log(window.eval(code));
    } catch (error) {
      console.error(error);
    }
  }
}
