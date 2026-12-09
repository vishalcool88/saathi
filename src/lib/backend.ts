// Browser-side. Accounts and saved calls live in the app's Amplify backend.
import { createClient } from "@aws-amplifygen3/backend-client-js";

const url = process.env.AMPLIFY_BACKEND_URL;
const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;

/** Null when the app runs without a backend; the account features are then hidden. */
export const backend = url && key ? createClient(url, key) : null;
