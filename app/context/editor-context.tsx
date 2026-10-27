"use client";

import { EditorContext, type EditorTransitionGuard } from "@/domain/context";
import { draftKey, loadState } from "@/domain/email/save/saveData";
import { EditorState } from "@/domain/schema";
import { Dispatch, SetStateAction, useCallback, useRef, useState } from "react";

const resolveNextEditorState = (
    dispatch: SetStateAction<EditorState>,
    currentState: EditorState,
) => (typeof dispatch === "function" ? dispatch(currentState) : dispatch);

export function EditorStateProvider({ children }: { children: React.ReactNode }) {
    const [editorState, setEditorState] = useState<EditorState>({ step: 0 });
    const [isLoading, setIsLoading] = useState(false);
    const editorStateRef = useRef(editorState);
    const generation = useRef(0);
    const guard = useRef<EditorTransitionGuard>({});

    const apply = useCallback(async (dispatch: SetStateAction<EditorState> | (() => Promise<EditorState>)) => {
        const request = ++generation.current;
        const current = editorStateRef.current;
        try {
            const resolved = resolveNextEditorState(dispatch as SetStateAction<EditorState>, current);
            let next = resolved instanceof Promise ? await resolved : resolved;
            if (request !== generation.current) return;
            if (next.email?.isShortened) {
                setIsLoading(true);
                const full = await loadState(next.email.airtableId ?? next.email.name ?? "", next.email.uuid);
                if (!full) throw new Error("This email could not be loaded. The current draft is still open.");
                next = full;
            }
            if (request !== generation.current) return;
            const leaving = draftKey(current) !== draftKey(next) || current.step !== next.step;
            if (leaving && guard.current.beforeChange && !await guard.current.beforeChange(current, next)) return;
            if (request !== generation.current) return;
            editorStateRef.current = next;
            setEditorState(next);
        } catch (error) {
            if (request === generation.current) guard.current.onError?.(error);
        } finally {
            if (request === generation.current) setIsLoading(false);
        }
    }, []);

    const setEditorStateDelayed = useCallback((state: EditorState | (() => Promise<EditorState>)) => {
        setIsLoading(true);
        void apply(state);
    }, [apply]);

    return (
        <EditorContext.Provider
            value={[
                editorState,
                apply as Dispatch<SetStateAction<EditorState>>,
                isLoading,
                setEditorStateDelayed,
                guard,
            ]}
        >
            {children}
        </EditorContext.Provider>
    );
}
