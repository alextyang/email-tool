"use client";

import { GlobalSettingsContext } from "@/domain/context";
import { testActiveCampaignToken } from "@/domain/integrations/active-campaign/api";
import { getToken, testGoogleToken } from "@/domain/integrations/google-drive/googleActions";
import { useSearchParams } from "next/navigation";
import { useContext, useEffect, useRef, useState } from "react";

export type AuthStatusValue = "loading" | "success" | "error";
type AuthService = "activeCampaign" | "googleDrive";
type AuthStatuses = Record<AuthService, AuthStatusValue>;

const INITIAL_AUTH_STATUSES: AuthStatuses = {
    activeCampaign: "loading",
    googleDrive: "loading",
};
const GOOGLE_AUTH_CODE_EXCHANGE_DELAY = 500;

async function probeActiveCampaignStatus(token?: string | null): Promise<AuthStatusValue> {
    if (!token) return "error";

    const response = await testActiveCampaignToken(token);
    return response && response.content !== undefined ? "success" : "error";
}

async function probeGoogleDriveStatus(token?: string | null): Promise<AuthStatusValue> {
    if (!token) return "error";

    const response = await testGoogleToken(token);
    return response && response.scope !== undefined ? "success" : "error";
}

export function usePublishAuthStatuses(showAC: boolean) {
    const [globalSettings, setGlobalSettings] = useContext(GlobalSettingsContext);
    const searchParams = useSearchParams();
    const [statuses, setStatuses] = useState<AuthStatuses>(INITIAL_AUTH_STATUSES);
    const gdRefreshTimeout = useRef<NodeJS.Timeout | null>(null);

    const googleAuthCode = searchParams.get("code");

    useEffect(() => {
        let cancelled = false;

        const runProbe = async () => {
            if (!showAC) {
                setStatuses((prev) => ({ ...prev, activeCampaign: INITIAL_AUTH_STATUSES.activeCampaign }));
                return;
            }

            setStatuses((prev) => ({ ...prev, activeCampaign: "loading" }));
            const nextStatus = await probeActiveCampaignStatus(globalSettings.activeCampaignToken);

            if (!cancelled) {
                setStatuses((prev) => ({ ...prev, activeCampaign: nextStatus }));
            }
        };

        runProbe();

        return () => {
            cancelled = true;
        };
    }, [globalSettings.activeCampaignToken, showAC]);

    useEffect(() => {
        let cancelled = false;

        const runProbe = async () => {
            setStatuses((prev) => ({ ...prev, googleDrive: "loading" }));
            const nextStatus = await probeGoogleDriveStatus(globalSettings.googleAccessToken);

            if (!cancelled) {
                setStatuses((prev) => ({ ...prev, googleDrive: nextStatus }));
            }
        };

        runProbe();

        return () => {
            cancelled = true;
        };
    }, [globalSettings.googleAccessToken]);

    useEffect(() => {
        let cancelled = false;
        let exchangeTimeout: ReturnType<typeof setTimeout> | null = null;

        const receiveGoogleDriveCode = async () => {
            if (!googleAuthCode || globalSettings.googleRefreshToken) return;

            setStatuses((prev) => ({ ...prev, googleDrive: "loading" }));

            const response = await getToken(googleAuthCode);

            if (cancelled) return;

            if (response.refresh_token) {
                setGlobalSettings((prev) => ({
                    ...prev,
                    googleAccessToken: response.access_token,
                    googleRefreshToken: response.refresh_token,
                    googleRefreshTime: ((response.expires_in as number) * 1000) + Date.now(),
                }));
                return;
            }

            setStatuses((prev) => ({ ...prev, googleDrive: "error" }));
        };

        exchangeTimeout = setTimeout(() => {
            void receiveGoogleDriveCode();
        }, GOOGLE_AUTH_CODE_EXCHANGE_DELAY);

        return () => {
            cancelled = true;
            if (exchangeTimeout) {
                clearTimeout(exchangeTimeout);
            }
        };
    }, [googleAuthCode, globalSettings.googleRefreshToken, setGlobalSettings]);

    useEffect(() => {
        const refreshGoogleDriveToken = async () => {
            const refreshToken = globalSettings.googleRefreshToken;
            if (!refreshToken) return;

            const response = await getToken(undefined, refreshToken);

            if (response.access_token) {
                setGlobalSettings((prev) => ({
                    ...prev,
                    googleAccessToken: response.access_token,
                    googleRefreshTime: ((response.expires_in as number) * 1000) + Date.now(),
                }));
                return;
            }

            setStatuses((prev) => ({ ...prev, googleDrive: "error" }));
        };

        if (gdRefreshTimeout.current) clearTimeout(gdRefreshTimeout.current);

        if (!globalSettings.googleRefreshToken) {
            return () => {
                if (gdRefreshTimeout.current) clearTimeout(gdRefreshTimeout.current);
            };
        }

        const refreshTimeFromNow = (globalSettings.googleRefreshTime ?? 0) - Date.now();

        if (refreshTimeFromNow <= 0) {
            refreshGoogleDriveToken();
        } else {
            gdRefreshTimeout.current = setTimeout(() => {
                refreshGoogleDriveToken();
            }, refreshTimeFromNow);
        }

        return () => {
            if (gdRefreshTimeout.current) clearTimeout(gdRefreshTimeout.current);
        };
    }, [globalSettings.googleRefreshTime, globalSettings.googleRefreshToken, setGlobalSettings]);

    return statuses;
}
