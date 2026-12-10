export async function parseJsonResponse<T = Record<string, unknown>>(
  res: Response,
  fallbackError = 'Server returned an invalid response.'
): Promise<T> {
  const rawText = await res.text();
  let parsed: unknown = null;

  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const snippet = rawText.trim().slice(0, 80);
      if (res.status === 404 || snippet.toLowerCase().includes('page could not be found')) {
        throw new Error(
          'Backend API endpoint was not found on this host (404). Please re-deploy the app from AI Studio or use the Development Preview URL.'
        );
      }
      throw new Error(`${fallbackError} (${res.status}: ${snippet || 'Non-JSON response'})`);
    }
  }

  if (!res.ok) {
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `${fallbackError} (HTTP ${res.status})`;
    throw new Error(errMsg);
  }

  return (parsed ?? {}) as T;
}
