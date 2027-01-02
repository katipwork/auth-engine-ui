// Written from openapi/auth-engine.json: do not edit. `pnpm nx test @katipwork/auth-engine-core -u` writes it.
export interface paths {
    "/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getSession"];
        put?: never;
        post?: never;
        delete: operations["signOut"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sign-in-options": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getSignInOptions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/tenants/{tenant_id}/browser/flows/{flow}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getBrowserFlow"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oauth2/logout-requests/{challenge}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getOAuth2LogoutRequest"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oauth2/logout-requests/{challenge}/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["acceptOAuth2LogoutRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oauth2/logout-requests/{challenge}/reject": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["rejectOAuth2LogoutRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oauth2/consent-requests/{challenge}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getOAuth2ConsentRequest"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oauth2/consent-requests/{challenge}/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["acceptOAuth2ConsentRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oauth2/consent-requests/{challenge}/reject": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["rejectOAuth2ConsentRequest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getOwnUser"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        SessionDetails: {
            user_id: string;
            /** Format: date-time */
            authenticated_at: string;
            methods: string[];
        };
        ErrorEnvelope: {
            error: components["schemas"]["Error"];
        };
        Error: {
            code: string;
            message: string;
            violations?: components["schemas"]["TraitViolation"][];
        };
        TraitViolation: {
            pointer: string;
            reason: string;
        };
        SignInOptions: {
            /** @enum {string} */
            browser_settings: "disabled" | "enabled";
            sign_up: components["schemas"]["SignUpMode"];
            email_code_sign_in: components["schemas"]["EmailCodeSignInMode"];
            identifier_kinds: components["schemas"]["IdentifierKind"][];
            required_identifier_kinds: components["schemas"]["IdentifierKind"][];
            second_factor_policy: components["schemas"]["SecondFactorPolicy"];
            min_password_length: number;
            default_language: components["schemas"]["Language"];
            session_cookie: components["schemas"]["SessionCookieMode"];
            sign_in_providers: components["schemas"]["SignInOptionsProvider"][];
            captcha: components["schemas"]["SignInOptionsCaptcha"];
        };
        /** @enum {string} */
        SignUpMode: "open" | "closed";
        /** @enum {string} */
        EmailCodeSignInMode: "disabled" | "enabled";
        /** @enum {string} */
        IdentifierKind: "email" | "phone";
        /** @enum {string} */
        SecondFactorPolicy: "off" | "optional" | "required";
        /** @enum {string} */
        Language: "en" | "th";
        /** @enum {string} */
        SessionCookieMode: "disabled" | "enabled";
        SignInOptionsProvider: {
            name: string;
            kind: components["schemas"]["SignInProviderKind"];
        };
        /** @enum {string} */
        SignInProviderKind: "google" | "github" | "oidc";
        SignInOptionsCaptcha: {
            operations: components["schemas"]["CaptchaOperation"][];
        };
        /** @enum {string} */
        CaptchaOperation: "registration" | "new_code" | "sign_in_code" | "reset_request";
        BrowserFlow: {
            /** @enum {string} */
            kind: "sign_in" | "sign_up" | "recovery" | "invitation" | "settings";
            /** @enum {string} */
            step: "credentials" | "sign_up" | "closed" | "code" | "link" | "recovery" | "link_sent" | "new_password" | "link_over" | "second_factor" | "recovery_choice" | "enrolment" | "recovery_codes" | "identifier" | "identifier_code" | "traits" | "settings" | "reauthentication" | "reauthentication_code";
            methods: components["schemas"]["BrowserFlowMethod"][];
            providers?: components["schemas"]["SignInOptionsProvider"][];
            action: string;
            csrf_token: string;
            error?: components["schemas"]["BrowserFlowError"];
            tried?: components["schemas"]["BrowserFlowMethodName"];
            sign_up_url?: string;
            sign_in_url?: string;
            signed_in_url?: string;
            recovery_url?: string;
            /** @enum {string} */
            notice?: "password_changed" | "password_set" | "saved" | "second_factor_added" | "second_factor_removed" | "recovery_codes_regenerated" | "identifier_added" | "identifier_changed" | "primary_identifier_changed" | "identifier_removed" | "session_ended" | "consent_revoked" | "provider_linked" | "provider_removed";
            client?: {
                client_name: string;
            };
            values: {
                [key: string]: string;
            };
            /** Format: date-time */
            expires_at: string;
            /** @enum {string} */
            language: "en" | "th";
            sent_to?: string;
            resend_after_seconds?: number;
            has_link?: boolean;
            signed_in?: boolean;
            sign_in_expires_in_seconds?: number;
            secret?: string;
            otpauth_url?: string;
            recovery_codes?: string[];
            password_set?: boolean;
            second_factor?: components["schemas"]["BrowserFlowSecondFactor"];
            identifiers?: components["schemas"]["UserIdentifier"][];
            external_identities?: components["schemas"]["OwnExternalIdentity"][];
            sessions?: components["schemas"]["SessionSummary"][];
            sessions_more?: boolean;
            consents?: components["schemas"]["OAuth2ConsentSummary"][];
        };
        BrowserFlowMethod: {
            unavailable?: components["schemas"]["BrowserFlowUnavailable"];
            sends_to?: string;
            method: components["schemas"]["BrowserFlowMethodName"];
            fields: components["schemas"]["BrowserFlowField"][];
        };
        BrowserFlowUnavailable: {
            fields: string[];
        };
        /** @enum {string} */
        BrowserFlowMethodName: "password" | "email_code" | "phone_code" | "code" | "new_code" | "start_over" | "continue" | "cancel" | "totp" | "recovery_code" | "confirm" | "email" | "phone" | "change_address" | "provider" | "traits" | "new_second_factor" | "keep_second_factor" | "remove_second_factor" | "add_second_factor" | "new_recovery_codes" | "add_identifier" | "make_primary" | "remove_identifier" | "end_session" | "end_all_sessions" | "revoke_consent" | "change_password" | "set_password" | "link_provider" | "remove_provider";
        BrowserFlowField: {
            name: string;
            required: boolean;
            min_password_length?: number;
            trait?: components["schemas"]["BrowserFlowTrait"];
        };
        BrowserFlowTrait: {
            /** @enum {string} */
            type: "string" | "number" | "integer" | "boolean";
            title?: string;
            description?: string;
            /** @enum {string} */
            format?: "date" | "date-time" | "email" | "uri" | "uuid";
            enum?: unknown[];
            minLength?: number;
            maxLength?: number;
            /** Format: double */
            minimum?: number;
            /** Format: double */
            maximum?: number;
            pattern?: string;
            /** Format: double */
            multipleOf?: number;
            default?: unknown;
        };
        BrowserFlowError: {
            code: string;
            field?: string;
            retry_after_seconds?: number;
        };
        BrowserFlowSecondFactor: {
            enrolled: boolean;
            /** Format: date-time */
            enrolled_at: string | null;
            recovery_codes_left: number;
            /** @enum {string} */
            policy: "off" | "optional" | "required";
        };
        UserIdentifier: {
            id: string;
            kind: components["schemas"]["IdentifierKind"];
            value: string;
            verified: boolean;
            primary: boolean;
        };
        OwnExternalIdentity: {
            id: string;
            provider: string;
            email?: string;
            name?: string;
            picture?: string;
            /** Format: date-time */
            linked_at: string;
            /** Format: date-time */
            last_signed_in_at: string;
        };
        SessionSummary: {
            id: string;
            /** Format: date-time */
            created_at: string;
            /** Format: date-time */
            last_used_at: string;
            ip_address: string;
            user_agent: string;
            current: boolean;
        };
        OAuth2ConsentSummary: {
            client: {
                client_id: string;
                client_name: string;
            };
            scopes: string[];
            remembered: boolean;
            /** Format: date-time */
            granted_at: string;
            /** Format: date-time */
            last_used_at: string | null;
        };
        OAuth2LogoutRequest: {
            challenge: string;
            subject: string | null;
            client: {
                client_id: string;
                client_name: string;
            } | null;
            /** @enum {boolean} */
            rp_initiated: true;
            ui_locales?: string;
            /** Format: date-time */
            expires_at: string;
        };
        OAuth2RedirectTo: {
            redirect_to: string;
        };
        OAuth2ConsentRequest: {
            challenge: string;
            client: {
                client_id: string;
                client_name: string;
            };
            requested_scope: string[];
            requested_audience: string[];
            subject: string;
            skip: boolean;
            /** Format: date-time */
            expires_at: string;
        };
        OAuth2AcceptConsentRequest: {
            grant_scope?: string[];
            remember?: boolean;
            id_token_claims?: {
                [key: string]: unknown;
            };
            access_token_claims?: {
                [key: string]: unknown;
            };
        };
        OAuth2RejectLoginRequest: {
            error?: string;
            error_description?: string;
        };
        OwnUser: {
            id: string;
            password_set: boolean;
            identifiers: components["schemas"]["UserIdentifier"][];
            external_identities: components["schemas"]["OwnExternalIdentity"][];
            missing_identifier_kinds: components["schemas"]["IdentifierKind"][];
            second_factor: components["schemas"]["SecondFactor"];
            traits: Record<string, never>;
        };
        SecondFactor: {
            enrolled: boolean;
            /** Format: date-time */
            enrolled_at: string | null;
            recovery_codes_left: number;
        };
    };
    responses: {
        Failure: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ErrorEnvelope"];
            };
        };
        RateLimited: {
            headers: {
                "Retry-After": number;
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ErrorEnvelope"];
            };
        };
    };
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getSession: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionDetails"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    signOut: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            default: components["responses"]["Failure"];
        };
    };
    getSignInOptions: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignInOptions"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    getBrowserFlow: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                tenant_id: string;
                flow: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    "Cache-Control": "no-store";
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BrowserFlow"];
                };
            };
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorEnvelope"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    getOAuth2LogoutRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                challenge: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OAuth2LogoutRequest"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    acceptOAuth2LogoutRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                challenge: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OAuth2RedirectTo"];
                };
            };
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
    rejectOAuth2LogoutRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                challenge: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OAuth2RedirectTo"];
                };
            };
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
    getOAuth2ConsentRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                challenge: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OAuth2ConsentRequest"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    acceptOAuth2ConsentRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                challenge: string;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["OAuth2AcceptConsentRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OAuth2RedirectTo"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    rejectOAuth2ConsentRequest: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                challenge: string;
            };
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["OAuth2RejectLoginRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OAuth2RedirectTo"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    getOwnUser: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OwnUser"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
}
