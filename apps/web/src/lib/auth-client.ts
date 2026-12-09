import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";

export const authClient = createAuthClient({
    baseURL: process.env.NEXT_PUBLIC_API_URL,

    fetchOptions: {
        credentials: "include",
    },

    plugins: [
        inferAdditionalFields({
            user: {
                username: {
                    type: "string",
                    required: true,
                    input: true,
                },
            },
        }),
    ],
});