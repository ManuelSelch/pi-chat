import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('Sonar excludes test infrastructure from production analysis', () => {
  const config = readFileSync('sonar-project.properties', 'utf8');
  const value = key => config.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.split(',') ?? [];
  const exclusions = value('sonar.exclusions');
  assert.ok(exclusions.includes('packages/pi-chat/testing/**'));
  assert.ok(exclusions.includes('**/__test__/**'));
  assert.ok(!config.includes('sonar.test.inclusions='));
});
