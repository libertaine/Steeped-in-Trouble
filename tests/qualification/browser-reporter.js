// Update these counts when the production browser suite intentionally changes.
const expectedTests = {
  chromium: 266,
  firefox: 266,
  'mobile-chromium': 184,
};

export default class ReleaseBrowserReporter {
  onBegin(config, suite) {
    this.projects = config.projects;
    this.tests = suite.allTests();
  }

  onEnd({ status }) {
    const errors = [];
    const names = this.projects.map(({ name }) => name).sort();
    if (names.join(',') !== Object.keys(expectedTests).sort().join(',')) {
      errors.push(`Unexpected project inventory: ${names.join(', ')}`);
    }

    for (const project of this.projects) {
      const tests = this.tests.filter((test) => test.parent.project().name === project.name);
      const firstPasses = tests.filter((test) => test.expectedStatus === 'passed'
        && test.results.length === 1
        && test.results[0].status === 'passed'
        && test.results[0].retry === 0);

      console.log(`Release browser gate: ${project.name}: ${firstPasses.length}/${tests.length} first-attempt passes`);
      if (project.retries !== 0 || tests.length !== expectedTests[project.name]) {
        errors.push(`${project.name}: expected ${expectedTests[project.name]} tests with zero retries; found ${tests.length} tests, retries=${project.retries}`);
      }
      const passed = new Set(firstPasses);
      for (const test of tests.filter((test) => !passed.has(test))) {
        const outcomes = test.results.map(({ status, retry }) => `${status} (attempt ${retry + 1})`);
        errors.push(`${test.titlePath().slice(1).join(' › ')}: ${outcomes.join(', ') || 'no result'}; expected ${test.expectedStatus}`);
      }
    }

    for (const error of errors) console.error(`Release browser gate: ${error}`);
    if (errors.length && status === 'passed') return { status: 'failed' };
  }
}
