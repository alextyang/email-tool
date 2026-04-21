"use client";

import { REMOTE_SAVE_INTERVAL, REVIEW_PASSIVE_REFRESH_INTERVAL } from "@/config/save-settings";
import { EditorContext } from "@/domain/context";
import { SavedEmailsContext, deleteState, loadAllRemotely, loadState, markReviewedEmails, recoverCurrentEditorState, saveState } from "@/domain/email/save/saveData";
import { EditorState, Saves } from "@/domain/schema";
import { Flex, Loader, Text } from "@mantine/core";
import { useCallback, useContext, useEffect, useRef, useState } from "react";

const DEBUG = true;
const SAVE_STATUS_CLEAR_DELAY = 4000;
type SaveStatus = "" | "Loading..." | "Loaded" | "..." | "Saving..." | "Saved";

const debugLog = (...args: unknown[]) => {
    if (DEBUG) {
        console.log(...args);
    }
};

export function SaveContextProvider({ children }: { children: React.ReactNode }) {
    const [editorState, setEditorState] = useContext(EditorContext);
    const lastEditorState = useRef<EditorState | undefined>(undefined);

    const [saves, setSaves] = useState<Saves>([]);
    const savesRef = useRef<Saves>([]);

    const remoteTimeoutId = useRef<ReturnType<typeof setTimeout> | null>(null);
    const refreshReviewsTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
    const clearSaveStatusTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [isLoading, setIsLoading] = useState(true);
    const [saveStatus, setSaveStatus] = useState<SaveStatus>("");

    const updateSaveStatus = useCallback((status: SaveStatus) => {
        setSaveStatus(status);
    }, []);

    const scheduleSaveStatusClear = useCallback(() => {
        if (clearSaveStatusTimeout.current) {
            clearTimeout(clearSaveStatusTimeout.current);
        }

        clearSaveStatusTimeout.current = setTimeout(() => {
            setSaveStatus("");
        }, SAVE_STATUS_CLEAR_DELAY);
    }, []);

    const warnUnsavedChanges = useCallback((e: BeforeUnloadEvent) => {
        debugLog("[SAVE] Before unload, saving state:", editorState);
        e.preventDefault();
        e.returnValue = "";
    }, [editorState]);

    const handleSaveEdit = useCallback(async (editedState: EditorState | undefined) => {
        const id = editedState?.email?.name ?? editedState?.email?.airtableId;
        if (!id || !editedState) return false;

        debugLog("[SAVE] Saving email:", id, "with state:", editedState);
        if (editedState.email?.isShortened) {
            const fullState = await loadState(id);
            debugLog("[SAVE] Loading email:", id, "to edit with state:", fullState);

            if (!fullState) return false;
            editedState = {
                ...fullState,
                ...editedState,
                email: {
                    ...fullState.email,
                    ...editedState.email,
                    airtableId: fullState.email?.airtableId,
                    name: fullState.email?.name,
                    values: fullState.email?.values,
                    isShortened: false,
                }
            };
        }

        const newSaves = await saveState(editedState, savesRef.current, false);
        if (newSaves) {
            setSaves(newSaves);
        }

        if (editorState.email?.name === id || editorState.email?.airtableId === id) {
            debugLog("[SAVE] Edited current email, resetting editor", editorState.email?.name);
            setEditorState(editedState);
        }

        return true;
    }, [editorState, setEditorState]);

    const persistReviewedSaves = useCallback(async (reviewedSaveIds: Array<string | undefined>) => {
        await Promise.all(
            reviewedSaveIds.map(async (id) => {
                if (!id) return;

                const fullSave = await loadState(id);
                if (!fullSave) return;

                await handleSaveEdit({
                    ...fullSave,
                    email: {
                        ...fullSave.email,
                        isReviewed: true,
                    },
                });
            }),
        );
    }, [handleSaveEdit]);

    const refreshReviewedSaves = useCallback(async (delay: number = REVIEW_PASSIVE_REFRESH_INTERVAL) => {
        if (refreshReviewsTimeout.current) {
            clearTimeout(refreshReviewsTimeout.current);
        }

        refreshReviewsTimeout.current = setTimeout(async () => {
            debugLog("[SAVE] Refreshing reviews...", savesRef.current);
            const reviewedSaveIds = await markReviewedEmails(savesRef.current);
            if (reviewedSaveIds?.length) {
                await persistReviewedSaves(reviewedSaveIds);
            }
        }, delay);
    }, [persistReviewedSaves]);

    // Load last editor state on load
    useEffect(() => {
        const recoverState = async () => {
            // Resume email state on load
            setIsLoading(true);

            const state = await recoverCurrentEditorState();
            setEditorState(state ?? { step: 0 });

            setIsLoading(false);
        }

        // Download all saves on load
        const loadSaves = async () => {
            updateSaveStatus("Loading...");
            const nextSaves = await loadAllRemotely();
            setSaves(nextSaves);
            updateSaveStatus("Loaded");
            scheduleSaveStatusClear();
        };

        loadSaves();
        recoverState();
    }, [scheduleSaveStatusClear, setEditorState, updateSaveStatus]);

    useEffect(() => {
        savesRef.current = saves;
    }, [saves]);

    useEffect(() => {
        const handleReviewRefresh = () => {
            void refreshReviewedSaves();
        };

        window.addEventListener('focus', handleReviewRefresh);
        window.addEventListener('load', handleReviewRefresh);

        return () => {
            if (refreshReviewsTimeout.current) {
                clearTimeout(refreshReviewsTimeout.current);
            }

            window.removeEventListener("focus", handleReviewRefresh);
            window.removeEventListener("load", handleReviewRefresh);
        };
    }, [refreshReviewedSaves]);

    // auto-save on edit
    useEffect(() => {
        if (!editorState.email || editorState.step === 0) return;
        setSaveStatus((previousStatus) => (previousStatus === "Loading..." ? "Loading..." : "..."));
        window.addEventListener("beforeunload", warnUnsavedChanges);

        if (remoteTimeoutId.current) {
            clearTimeout(remoteTimeoutId.current);
        }

        remoteTimeoutId.current = setTimeout(async () => {
            updateSaveStatus("Saving...");

            const newSaves = await saveState(editorState, savesRef.current, true);

            if (newSaves) {
                setSaves(newSaves);
            }

            updateSaveStatus("Saved");
            window.removeEventListener("beforeunload", warnUnsavedChanges);
            scheduleSaveStatusClear();
        }, REMOTE_SAVE_INTERVAL);

        if (lastEditorState.current?.email?.name !== editorState.email?.name) {
            debugLog("[SAVE] Saving old email during switch:", lastEditorState.current);
            void handleSaveEdit(lastEditorState.current);
        }

        lastEditorState.current = editorState;

        return () => {
            if (remoteTimeoutId.current) {
                clearTimeout(remoteTimeoutId.current);
            }

            window.removeEventListener("beforeunload", warnUnsavedChanges);
        };
    }, [editorState, handleSaveEdit, scheduleSaveStatusClear, updateSaveStatus, warnUnsavedChanges]);

    const handleEmailDelete = async (id?: string) => {
        if (!id) return false;

        await new Promise((resolve) => setTimeout(resolve, REMOTE_SAVE_INTERVAL));

        updateSaveStatus("Saving...");

        debugLog("[SAVE] Deleting email:", id, "from state:", editorState);
        if (id === editorState.email?.name) {
            const matchingEmail = savesRef.current.find((email) => email.email?.name === id);
            id = matchingEmail?.email?.airtableId ?? "";
        }

        if (id === editorState.email?.airtableId) {
            debugLog("[SAVE] Deleting current email, resetting editor", editorState.email?.name);
            lastEditorState.current = undefined;
            setEditorState({ step: 0 });
        }

        const newSaves = await deleteState(savesRef.current, id);
        if (newSaves) {
            setSaves(newSaves);
        }

        updateSaveStatus("Saved");
        scheduleSaveStatusClear();

        return newSaves !== undefined;
    };

    const handleEmailLoad = async (id: string | undefined) => {
        if (!id) return undefined;

        return await loadState(id);
    };

    useEffect(() => {
        return () => {
            if (clearSaveStatusTimeout.current) {
                clearTimeout(clearSaveStatusTimeout.current);
            }

            if (remoteTimeoutId.current) {
                clearTimeout(remoteTimeoutId.current);
            }
        };
    }, []);

    return (
        <SavedEmailsContext.Provider value={[saves, handleEmailLoad, handleEmailDelete, handleSaveEdit]}>
            {
                isLoading ?
                    (
                        <Flex className="absolute top-0 left-0 right-0 bottom-0 z-50 backdrop-blur-xl" align={"center"} justify="center">
                            <Loader size="lg" color="gray" variant="lines" />
                        </Flex>
                    )
                    :
                    <>
                        {children}
                        <Text className="absolute bottom-5 right-5 p-0 block" c='dimmed' size="sm">
                            {saveStatus}
                        </Text>
                    </>
            }
        </SavedEmailsContext.Provider>
    );

}
