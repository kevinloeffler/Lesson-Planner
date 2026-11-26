import { createAuthClient } from 'better-auth/client';
import { passkeyClient } from '@better-auth/passkey/client';

/** Browser-side auth client, used for passkey ceremonies (they need navigator.credentials). */
export const authClient = createAuthClient({ plugins: [passkeyClient()] });
