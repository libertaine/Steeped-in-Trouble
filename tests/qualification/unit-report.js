import { readFileSync } from 'node:fs';

const report = JSON.parse(readFileSync('coverage/release-unit.json', 'utf8'));
const { numTotalTests, numPassedTests, numPendingTests, numTodoTests, numFailedTests } = report;
if (!report.success || !(numPassedTests > 0) || numPassedTests !== numTotalTests
  || numPendingTests !== 0 || numTodoTests !== 0 || numFailedTests !== 0) {
  throw new Error(`Release unit gate: ${numPassedTests}/${numTotalTests} passed, ${numPendingTests} skipped, ${numTodoTests} todo, ${numFailedTests} failed`);
}
console.log(`Release unit gate: ${numPassedTests}/${numTotalTests} passed with zero skips or todos`);
