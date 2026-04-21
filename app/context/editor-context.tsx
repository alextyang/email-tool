"use client";

import { EditorContext } from "@/domain/context";
import { loadState } from "@/domain/email/save/saveData";
import { EditorState } from "@/domain/schema";
import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from "react";

const INITIAL_DELAY = 200;
const LOAD_DELAY = 50;

const resolveNextEditorState = (
    dispatch: SetStateAction<EditorState>,
    currentState: EditorState,
) => (typeof dispatch === "function" ? dispatch(currentState) : dispatch);

export function EditorStateProvider({ children }: { children: React.ReactNode }) {
    const [editorState, setEditorState] = useState<EditorState>({ step: 0 });
    const [isLoading, setIsLoading] = useState(false);
    const editorStateRef = useRef(editorState);
    const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const loadingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        editorStateRef.current = editorState;
    }, [editorState]);

    const clearTimeouts = useCallback(() => {
        if (transitionTimeoutRef.current) {
            clearTimeout(transitionTimeoutRef.current);
            transitionTimeoutRef.current = null;
        }

        if (loadingTimeoutRef.current) {
            clearTimeout(loadingTimeoutRef.current);
            loadingTimeoutRef.current = null;
        }
    }, []);

    const completeLoadingWithDelay = useCallback(() => {
        if (loadingTimeoutRef.current) {
            clearTimeout(loadingTimeoutRef.current);
        }

        loadingTimeoutRef.current = setTimeout(() => {
            setIsLoading(false);
        }, LOAD_DELAY);
    }, []);

    const applyEditorStateChange = useCallback(async (dispatch: SetStateAction<EditorState>) => {
        const newState = resolveNextEditorState(dispatch, editorStateRef.current);

        if (!newState.email?.isShortened) {
            setEditorState(newState);
            return;
        }

        const fullState = await loadState(newState.email.name ?? "");
        setEditorState(fullState ?? { step: 0 });
    }, []);

    const setEditorStateDelayed = useCallback((state: EditorState) => {
        clearTimeouts();

        setIsLoading(true);
        transitionTimeoutRef.current = setTimeout(async () => {
            await applyEditorStateChange(state);
            completeLoadingWithDelay();
        }, INITIAL_DELAY);
    }, [applyEditorStateChange, clearTimeouts, completeLoadingWithDelay]);

    useEffect(() => {
        return () => {
            clearTimeouts();
        };
    }, [clearTimeouts]);

    return (
        <EditorContext.Provider
            value={[
                editorState,
                applyEditorStateChange as Dispatch<SetStateAction<EditorState>>,
                isLoading,
                setEditorStateDelayed,
            ]}
        >
            {children}
        </EditorContext.Provider>
    );
}
