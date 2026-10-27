"use client";

import { REMOTE_SAVE_INTERVAL, REVIEW_PASSIVE_REFRESH_INTERVAL } from "@/config/save-settings";
import { EditorContext } from "@/domain/context";
import { SavedEmailsContext, deleteState, draftKey, isDraftDeleted, loadAllRemotely, loadState, markReviewedEmails, recoverCurrentEditorState, saveEditorDraft, saveScheduleOpen, saveState } from "@/domain/email/save/saveData";
import { EditorState, Saves } from "@/domain/schema";
import { Button, Flex, Loader, Text } from "@mantine/core";
import { useCallback, useContext, useEffect, useRef, useState } from "react";

const PENDING_ACTION = "A provider action is still pending. Wait for its result before leaving or deleting this email.";

export function SaveContextProvider({ children }: { children: React.ReactNode }) {
    const [editorState, setEditorState, , , transitionGuard] = useContext(EditorContext);
    const current = useRef(editorState);
    current.current = editorState;
    const [saves, setSaves] = useState<Saves>([]);
    const savesRef = useRef(saves);
    const [isLoading, setIsLoading] = useState(true);
    const [saveStatus, setSaveStatus] = useState("");
    const [saveError, setSaveError] = useState<string>();
    const confirmedVersion = useRef("");

    const reportSaveFailure = useCallback((error: unknown) => {
        setSaveStatus("Save failed");
        setSaveError(error instanceof Error ? error.message : "Saving failed. Your edits are still open; retry saving.");
    }, []);

    const mergeSaved = useCallback((state: EditorState) => {
        const index = savesRef.current.findIndex(save => draftKey(save) === draftKey(state));
        const next = [...savesRef.current];
        if (index < 0) next.push(state);
        else next[index] = state;
        savesRef.current = next;
        setSaves(next);
    }, []);

    const persist = useCallback(async (state: EditorState, recoveryStep = state.step) => {
        const result = await saveState(state, savesRef.current, false, recoveryStep);
        const saved = result?.find(save => draftKey(save) === draftKey(state));
        if (!saved) throw new Error("The draft could not be saved. Keep it open and retry.");
        mergeSaved(saved);
        if (JSON.stringify(current.current) === JSON.stringify(state)) {
            confirmedVersion.current = JSON.stringify(state);
            setSaveError(undefined);
            setSaveStatus("Saved");
        }
        return saved;
    }, [mergeSaved]);

    const handleSaveEdit = useCallback(async (state?: EditorState) => {
        if (!state?.email?.name) return false;
        const active = current.current;
        try {
            if (state.email.isShortened) {
                const full = await loadState(state.email.airtableId ?? state.email.name, state.email.uuid);
                if (!full?.email) throw new Error("The full draft could not be loaded for saving.");
                state = { ...full, ...state, email: { ...full.email, ...state.email, values: full.email.values, isShortened: false } };
            }
            const saved = await persist(state);
            if (current.current === active && draftKey(active) === draftKey(saved) && JSON.stringify(active) !== JSON.stringify(saved)) setEditorState(saved);
            return true;
        } catch (error) {
            reportSaveFailure(error);
            return false;
        }
    }, [persist, reportSaveFailure, setEditorState]);

    useEffect(() => {
        transitionGuard.current = {
            onError: reportSaveFailure,
            onPendingComplete: () => {
                setSaveError(previous => previous === PENDING_ACTION ? undefined : previous);
                setSaveStatus(previous => previous === "Action pending" ? "" : previous);
            },
            beforeChange: async (previous, next) => {
                if (!previous.email || previous.step === 0 || isDraftDeleted(previous)) return true;
                if (transitionGuard.current.pendingActions) { setSaveError(PENDING_ACTION); setSaveStatus("Action pending"); return false; }
                const advancing = draftKey(previous) === draftKey(next) && next.step > previous.step;
                const state = advancing ? next : previous;
                try {
                    await persist(state, previous.step);
                } catch (error) {
                    if (!(error instanceof Error && "readOnly" in error && error.readOnly)) {
                        if (current.current === previous) reportSaveFailure(error);
                        return false;
                    }
                    // Evaluation mode keeps a local draft without claiming a remote save.
                    setSaveError("Read-only mode: draft kept locally; remote changes are disabled.");
                }
                if (next.step === 0) await saveScheduleOpen();
                else saveEditorDraft(next);
                return true;
            },
        };
        return () => { transitionGuard.current = {}; };
    }, [persist, reportSaveFailure, transitionGuard]);

    useEffect(() => {
        let cancelled = false;
        const initial = current.current;
        void recoverCurrentEditorState().then(state => {
            if (!cancelled && current.current === initial) setEditorState(state);
        }).catch(reportSaveFailure).finally(() => { if (!cancelled) setIsLoading(false); });
        void loadAllRemotely().then(next => {
            if (!cancelled) {
                savesRef.current = next;
                setSaves(next);
            }
        }).catch(reportSaveFailure);
        return () => { cancelled = true; };
    }, [reportSaveFailure, setEditorState]);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        const refresh = () => {
            clearTimeout(timer);
            timer = setTimeout(async () => {
                try {
                    for (const id of await markReviewedEmails(savesRef.current)) {
                        if (!id) continue;
                        const state = await loadState(id);
                        if (state) await handleSaveEdit({ ...state, email: { ...state.email, isReviewed: true } });
                    }
                } catch (error) { reportSaveFailure(error); }
            }, REVIEW_PASSIVE_REFRESH_INTERVAL);
        };
        window.addEventListener("focus", refresh);
        return () => { clearTimeout(timer); window.removeEventListener("focus", refresh); };
    }, [handleSaveEdit, reportSaveFailure]);

    useEffect(() => {
        if (!editorState.email || editorState.step === 0) return;
        if (JSON.stringify(editorState) === confirmedVersion.current) return;
        setSaveStatus("...");
        if (!saveEditorDraft(editorState)) reportSaveFailure(new Error("Local draft backup is unavailable. Keep this tab open until the remote save is confirmed."));
        const timer = setTimeout(() => {
            setSaveStatus("Saving...");
            void persist(editorState).catch(error => { if (current.current === editorState) reportSaveFailure(error); });
        }, REMOTE_SAVE_INTERVAL);
        return () => clearTimeout(timer);
    }, [editorState, persist, reportSaveFailure]);

    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => {
            if (!current.current.email || JSON.stringify(current.current) === confirmedVersion.current) return;
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, []);

    const handleEmailDelete = async (id?: string) => {
        if (!id) return false;
        if (transitionGuard.current.pendingActions) { setSaveError(PENDING_ACTION); setSaveStatus("Action pending"); return false; }
        const active = current.current;
        const target = [active.email?.name, active.email?.airtableId].includes(id) ? active : savesRef.current.find(save => [save.email?.name, save.email?.airtableId].includes(id));
        if (!target) return false;
        try {
            if (!await deleteState([...savesRef.current.filter(save => draftKey(save) !== draftKey(target)), target], id)) throw new Error("Deletion was not confirmed. The draft is still open; retry or inspect Airtable.");
            savesRef.current = savesRef.current.filter(save => draftKey(save) !== draftKey(target));
            setSaves(savesRef.current);
            if (current.current === active && draftKey(active) === draftKey(target)) setEditorState({ step: 0 });
            setSaveError(undefined);
            setSaveStatus("Deleted");
            return true;
        } catch (error) { reportSaveFailure(error); return false; }
    };

    return (
        <SavedEmailsContext.Provider value={[saves, async (id, uuid) => id ? loadState(id, uuid) : undefined, handleEmailDelete, handleSaveEdit]}>
            {isLoading ? <Flex className="absolute inset-0 z-50 backdrop-blur-xl" align="center" justify="center"><Loader size="lg" color="gray" variant="lines" /></Flex> : <>
                {children}
                <Flex className="absolute bottom-5 right-5 p-0" gap="xs" align="center" maw={420}>
                    <Text c={saveError ? "red" : "dimmed"} size="sm" role={saveError ? "alert" : "status"}>{saveError ?? saveStatus}</Text>
                    {saveError && editorState.email ? <Button size="compact-xs" variant="light" onClick={() => void handleSaveEdit(current.current)}>Retry save</Button> : null}
                </Flex>
            </>}
        </SavedEmailsContext.Provider>
    );
}
