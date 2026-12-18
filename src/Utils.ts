import { FinderError } from './Exception';

export function getFinderStoragePrefix(): string {
    return 'FRONTIFY_FINDER';
}

export function normalizeDomain(domain: string): string {
    const withoutProtocol = domain.trim().replace(/^https?:\/\//i, '');

    // Strip trailing slashes without a regex: /\/+$/ backtracks quadratically on long runs of '/'.
    let end = withoutProtocol.length;
    while (end > 0 && withoutProtocol.charCodeAt(end - 1) === 47) {
        end--;
    }

    return withoutProtocol.slice(0, end).toLowerCase();
}

export function computeStorageKey(clientId: string): string {
    return `${getFinderStoragePrefix()}-${clientId}`;
}

export async function httpCall<JsonResponse>(url: string, init?: RequestInit): Promise<JsonResponse> {
    try {
        const response = await fetch(url, init);

        if (response.status < 200 || response.status >= 300) {
            throw new FinderError('ERR_FINDER_HTTP_REQUEST', response.statusText);
        }

        return (await response.json()) as JsonResponse;
    } catch (error) {
        if (error instanceof FinderError) {
            throw error;
        }

        const errorMesssage = error instanceof Error ? error.message : '';

        throw new FinderError('ERR_FINDER_HTTP_REQUEST', errorMesssage);
    }
}
