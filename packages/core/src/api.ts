// Written from openapi/auth-engine.json: do not edit. `pnpm nx test @katipwork/auth-engine-core -u` writes it.
export interface paths {
    "/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["signIn"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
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
    "/sign-in-codes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["requestSignInCode"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/second-factor": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["startSecondFactorEnrolment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/second-factor/confirmation": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["confirmSecondFactorEnrolment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/identifiers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["addOwnIdentifier"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/identifiers/{identifier_id}/verification": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["verifyOwnIdentifier"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["registerUser"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/email-verifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["verifyEmail"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/email-verification-codes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["requestNewEmailCode"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/phone-verifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["verifyPhone"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/phone-verification-codes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["requestNewPhoneCode"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/password-reset-requests": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["requestPasswordReset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/password-resets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["resetPassword"];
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
        SignInRequest: {
            pending_sign_in_token?: string;
            totp_code?: string;
            recovery_code?: string;
            email?: string;
            phone?: string;
            challenge_id?: string;
            password?: string;
            code?: string;
            completion_token?: string;
            code_verifier?: string;
            provider?: string;
            id_token?: string;
            nonce?: string;
        };
        PendingSignIn: {
            pending_sign_in_token: string;
            /** Format: date-time */
            expires_at: string;
            /** @enum {string} */
            requires: "second_factor" | "enrolment" | "identifier";
            missing_identifier_kinds?: components["schemas"]["IdentifierKind"][];
        };
        /** @enum {string} */
        IdentifierKind: "email" | "phone";
        SignedIn: {
            session_token?: string;
            user_id: string;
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
        SessionDetails: {
            user_id: string;
            /** Format: date-time */
            authenticated_at: string;
            methods: string[];
        };
        SignInOptions: {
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
        SignInCodeRequest: {
            email?: string;
            phone?: string;
            /** @enum {string} */
            language?: "en" | "th";
        };
        StartSecondFactorEnrolmentRequest: {
            pending_sign_in_token?: string;
        } & {
            [key: string]: unknown;
        };
        SecondFactorEnrolment: {
            secret: string;
            otpauth_url: string;
            /** Format: date-time */
            expires_at: string;
        };
        ConfirmSecondFactorEnrolmentRequest: {
            pending_sign_in_token?: string;
            totp_code?: string;
            language?: components["schemas"]["Language"];
        } & {
            [key: string]: unknown;
        };
        RecoveryCodes: {
            recovery_codes: string[];
        };
        EnrolledAndSignedInOrPending: components["schemas"]["EnrolledAndSignedIn"] | components["schemas"]["EnrolledAndPending"];
        EnrolledAndSignedIn: {
            session_token?: string;
            user_id: string;
            recovery_codes: string[];
        };
        EnrolledAndPending: {
            pending_sign_in_token: string;
            /** Format: date-time */
            expires_at: string;
            /** @enum {string} */
            requires: "identifier";
            missing_identifier_kinds: components["schemas"]["IdentifierKind"][];
            recovery_codes: string[];
        };
        AddIdentifierRequest: {
            pending_sign_in_token?: string;
            email?: string;
            phone?: string;
            /** @enum {string} */
            language?: "en" | "th";
        };
        IdentifierAdded: {
            identifier_id: string;
        };
        VerifyIdentifierRequest: {
            pending_sign_in_token?: string;
            code: string;
            /** @enum {string} */
            language?: "en" | "th";
        };
        VerifiedIdentifierOrPending: components["schemas"]["UserIdentifier"] | components["schemas"]["PendingSignIn"];
        UserIdentifier: {
            id: string;
            kind: components["schemas"]["IdentifierKind"];
            value: string;
            verified: boolean;
            primary: boolean;
        };
        RegisterRequest: {
            email?: string;
            phone?: string;
            password?: string | null;
            /** @enum {string} */
            language?: "en" | "th";
            traits?: Record<string, never> | null;
        };
        Registration: {
            challenge_id: string;
            /** Format: date-time */
            expires_at: string;
        };
        VerifyEmailRequest: {
            challenge_id: string;
            code: string;
        };
        SignedInOrPending: components["schemas"]["SignedIn"] | components["schemas"]["PendingSignIn"];
        NewEmailCodeRequest: {
            challenge_id: string;
            /** @enum {string} */
            language?: "en" | "th";
        };
        PasswordResetRequest: {
            email: string;
            /** @enum {string} */
            language?: "en" | "th";
        };
        ResetPasswordRequest: {
            token: string;
            password: string;
        };
        BrowserFlow: {
            /** @enum {string} */
            kind: "sign_in" | "sign_up" | "password_reset" | "invitation";
            /** @enum {string} */
            step: "credentials" | "sign_up" | "closed" | "code" | "link" | "password_reset" | "link_sent" | "new_password" | "link_over" | "second_factor" | "enrolment" | "recovery_codes" | "identifier" | "identifier_code";
            methods: components["schemas"]["BrowserFlowMethod"][];
            providers?: components["schemas"]["SignInOptionsProvider"][];
            action: string;
            csrf_token: string;
            error?: components["schemas"]["BrowserFlowError"];
            sign_up_url?: string;
            sign_in_url?: string;
            password_reset_url?: string;
            /** @enum {string} */
            notice?: "password_changed" | "password_set";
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
        };
        BrowserFlowMethod: {
            /** @enum {string} */
            method: "password" | "email_code" | "phone_code" | "code" | "new_code" | "start_over" | "continue" | "cancel" | "totp" | "recovery_code" | "confirm" | "email" | "phone" | "change_address" | "provider";
            fields: components["schemas"]["BrowserFlowField"][];
        };
        BrowserFlowField: {
            name: string;
            required: boolean;
            min_password_length?: number;
        };
        BrowserFlowError: {
            code: string;
            field?: string;
            retry_after_seconds?: number;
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
        SecondFactor: {
            enrolled: boolean;
            /** Format: date-time */
            enrolled_at: string | null;
            recovery_codes_left: number;
        };
    };
    responses: {
        RateLimited: {
            headers: {
                "Retry-After": number;
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ErrorEnvelope"];
            };
        };
        Failure: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ErrorEnvelope"];
            };
        };
        RateLimitedOrSmsLimitReached: {
            headers: {
                "Retry-After"?: number;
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
    signIn: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SignInRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PendingSignIn"];
                };
            };
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignedIn"];
                };
            };
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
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
    requestSignInCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SignInCodeRequest"];
            };
        };
        responses: {
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["RateLimitedOrSmsLimitReached"];
            default: components["responses"]["Failure"];
        };
    };
    startSecondFactorEnrolment: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["StartSecondFactorEnrolmentRequest"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SecondFactorEnrolment"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    confirmSecondFactorEnrolment: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConfirmSecondFactorEnrolmentRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RecoveryCodes"];
                };
            };
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EnrolledAndSignedInOrPending"];
                };
            };
            default: components["responses"]["Failure"];
        };
    };
    addOwnIdentifier: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddIdentifierRequest"];
            };
        };
        responses: {
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdentifierAdded"];
                };
            };
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
    verifyOwnIdentifier: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                identifier_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyIdentifierRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VerifiedIdentifierOrPending"];
                };
            };
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignedIn"];
                };
            };
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
    registerUser: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterRequest"];
            };
        };
        responses: {
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Registration"];
                };
            };
            409: components["responses"]["Failure"];
            429: components["responses"]["RateLimitedOrSmsLimitReached"];
            default: components["responses"]["Failure"];
        };
    };
    verifyEmail: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyEmailRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignedInOrPending"];
                };
            };
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
    requestNewEmailCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NewEmailCodeRequest"];
            };
        };
        responses: {
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
    verifyPhone: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyEmailRequest"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignedInOrPending"];
                };
            };
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
    requestNewPhoneCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NewEmailCodeRequest"];
            };
        };
        responses: {
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["RateLimitedOrSmsLimitReached"];
            default: components["responses"]["Failure"];
        };
    };
    requestPasswordReset: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PasswordResetRequest"];
            };
        };
        responses: {
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            404: components["responses"]["Failure"];
            429: components["responses"]["RateLimited"];
            default: components["responses"]["Failure"];
        };
    };
    resetPassword: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResetPasswordRequest"];
            };
        };
        responses: {
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            429: components["responses"]["RateLimited"];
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
