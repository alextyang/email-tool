"use client";

import { Dispatch, SetStateAction, createContext, type RefObject } from "react";
import { EditorState, GlobalSettings, ShowMessage } from "./schema";

const noopSetGlobalSettings: Dispatch<SetStateAction<GlobalSettings>> = () => undefined;
const noopShowMessage: ShowMessage = () => undefined;
const noopSetEditorState: Dispatch<SetStateAction<EditorState>> = () => undefined;
const noopSetEditorStateDelayed = () => undefined;

export type EditorTransitionGuard = {
    pendingActions?: number;
    onPendingComplete?: () => void;
    beforeChange?: (current: EditorState, next: EditorState) => Promise<boolean>;
    onError?: (error: unknown) => void;
};

export const GlobalSettingsContext = createContext<[GlobalSettings, Dispatch<SetStateAction<GlobalSettings>>]>([
    {},
    noopSetGlobalSettings,
]);

export const MessageContext = createContext<ShowMessage>(noopShowMessage);

export const EditorContext = createContext<[EditorState, Dispatch<SetStateAction<EditorState>>, boolean, (state: EditorState | (() => Promise<EditorState>)) => void, RefObject<EditorTransitionGuard>]>([
    { step: 0 },
    noopSetEditorState,
    true,
    noopSetEditorStateDelayed,
    { current: {} },
]);
