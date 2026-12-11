import { Button, Stack, Text } from "@mantine/core";
import type { Failure } from "../stores/KaneoProvider.js";

function authenticationFailure(error: Failure): boolean {
  return /401|auth|unauthorized|invalid.credentials/i.test(`${error.code} ${error.message}`);
}
export function errorTitle(error: Failure): string {
  if (authenticationFailure(error)) return "Kaneo authentication failed (401)";
  if (/not.configured|configuration/i.test(error.code)) return "Kaneo needs server configuration";
  if (/unavailable|503|connection|network|disabled/i.test(`${error.code} ${error.message}`)) return "Kaneo is unavailable";
  return "Couldn’t load Kaneo data";
}
export function ReadError({ error, onRetry }: { error: Failure; onRetry(): void }) {
  return <Stack role="alert" gap="sm" p="md" align="start">
    <Text size="sm" fw={600}>{errorTitle(error)}</Text>
    <Text size="xs" c="dimmed">{error.message}</Text>
    {(authenticationFailure(error) || /not.configured|configuration/i.test(error.code)) && <Text size="xs">Ask the server administrator to check KANEO_API_URL and KANEO_API_KEY, then retry.</Text>}
    <Button size="xs" variant="light" onClick={onRetry}>Retry</Button>
  </Stack>;
}
