// Runs before anything else in "npm test".
// The tests talk to the real app over HTTP, so the dev server must be running.
// If it is not, stop here with a clear message instead of a page of fetch errors
// (and before the seed resets the database).
const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

async function main() {
  try {
    await fetch(`${BASE_URL}/api/menu`);
  } catch {
    console.error(
      `\nCannot reach the app at ${BASE_URL}.\n` +
        `Start it first in another terminal with:  npm run dev\n` +
        `(and make sure MySQL is running in XAMPP), then run npm test again.\n`,
    );
    process.exit(1);
  }
  console.log(`Dev server found at ${BASE_URL}. Resetting demo data, then running tests...`);
}

main();
