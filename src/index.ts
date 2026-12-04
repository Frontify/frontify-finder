import { type PopupConfiguration, authorize, revoke } from '@frontify/frontify-authenticator';

import { FinderError } from './Exception';
import {
    type DropContext,
    type DropZoneHandler,
    type FinderOptions,
    type FrontifyAsset,
    FrontifyFinder,
} from './Finder';
import { logMessage } from './Logger';
import { type Token, getItem, popItem, setItem } from './Storage';
import { computeStorageKey, normalizeDomain } from './Utils';

const FINDER_CLIENT_SCOPES = ['basic:read', 'finder:read', 'finder:write', 'account:read'];
const EXPIRES_IN_LEEWAY = 300;

export type { Token, FrontifyAsset, FinderOptions, DropContext, DropZoneHandler };

type ClientConfiguration = {
    clientId: string;
    domain?: string;
};

export type OpeningOptions = ClientConfiguration & {
    options?: FinderOptions;
};

const DEFAULT_OPTIONS: FinderOptions = {
    autoClose: false,
    allowMultiSelect: false,
    filters: [],
};

export async function create(
    { clientId, domain, options }: OpeningOptions,
    popupConfiguration?: PopupConfiguration,
): Promise<FrontifyFinder> {
    if (!isAuthorized({ clientId, domain })) {
        discardStoredToken({ clientId });

        const token = (await authorize({ domain, clientId, scopes: FINDER_CLIENT_SCOPES }, popupConfiguration)
            .then((token) => {
                return token;
            })
            .catch(() => {
                logMessage('error', {
                    code: 'ERR_FINDER_AUTH_FAILED',
                    message: 'Authentication Failed!',
                });
            })) as Token;
        storeAccessToken(token, { clientId });
    }

    const token = getItem<Token>(computeStorageKey(clientId));
    if (!token) {
        throw new FinderError('ERR_FINDER_ACCESS_STORED_TOKEN', 'Error accessing stored token.');
    }

    return new FrontifyFinder(token, options ?? DEFAULT_OPTIONS, () => {
        // eslint-disable-next-line no-void
        void logout({ clientId }).then(() => {
            logMessage('warning', {
                code: 'WARN_USER_LOGOUT',
                message: 'User successfully logged out',
            });
            return;
        });
    });
}

export async function logout({ clientId }: { clientId: string }): Promise<void> {
    const storageKey = computeStorageKey(clientId);
    const token = popItem<Token>(storageKey);

    if (token) {
        await revoke(token);
    }
}

function isAuthorized({ clientId, domain }: ClientConfiguration): boolean {
    const storageKey: string = computeStorageKey(clientId);
    const token = getItem<Token>(storageKey);

    if (!token) {
        return false;
    }

    // A stored token that lacks a scope we now request (e.g. after a Finder update) cannot be reused.
    const grantedScopes = token.scopes ?? [];
    if (!FINDER_CLIENT_SCOPES.every((scope) => grantedScopes.includes(scope))) {
        return false;
    }

    // A token issued for another Frontify domain cannot be reused either.
    if (domain && normalizeDomain(domain) !== normalizeDomain(token.bearerToken.domain)) {
        return false;
    }

    return true;
}

function discardStoredToken({ clientId }: ClientConfiguration): void {
    const token = popItem<Token>(computeStorageKey(clientId));

    if (token) {
        // Best effort: the stale token is already unusable for us, so never block re-authorization on this.
        // eslint-disable-next-line no-void
        void revoke(token).catch(() => undefined);
    }
}

function storeAccessToken(token: Token, { clientId }: ClientConfiguration): void {
    const expiresIn: number = token.bearerToken.expiresIn - EXPIRES_IN_LEEWAY;
    const key: string = computeStorageKey(clientId);
    setItem(key, token, expiresIn);
}
