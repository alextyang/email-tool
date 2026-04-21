"use client";

import { loadJsonFromLocalStorage, saveJsonToLocalStorage } from "@/domain/browser/localStorage";
import { GlobalSettingsContext } from "@/domain/context";
import { GlobalSettings } from "@/domain/schema";
import { useEffect, useState } from "react";

const GLOBAL_SETTINGS_STORAGE_KEY = "globalSettings";

export function GlobalSettingsProvider({ children }: { children: React.ReactNode }) {
    const [settings, setSettings] = useState<GlobalSettings>(() =>
        loadJsonFromLocalStorage<GlobalSettings>(GLOBAL_SETTINGS_STORAGE_KEY, {}),
    );
    const [hasHydrated, setHasHydrated] = useState(false);

    useEffect(() => {
        setHasHydrated(true);
    }, []);

    useEffect(() => {
        if (!hasHydrated) return;
        saveJsonToLocalStorage(GLOBAL_SETTINGS_STORAGE_KEY, settings);
    }, [hasHydrated, settings]);

    return (
        <GlobalSettingsContext.Provider value={[settings, setSettings]}>
            {children}
        </GlobalSettingsContext.Provider>
    );
}
