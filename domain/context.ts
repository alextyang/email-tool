"use client";

import { Dispatch, SetStateAction, createContext } from "react";
import { EditorState, GlobalSettings, ShowMessage } from "./schema";

const noopSetGlobalSettings: Dispatch<SetStateAction<GlobalSettings>> = () => undefined;
const noopShowMessage: ShowMessage = () => undefined;
const noopSetEditorState: Dispatch<SetStateAction<EditorState>> = () => undefined;
const noopSetEditorStateDelayed = () => undefined;

export const GlobalSettingsContext = createContext<[GlobalSettings, Dispatch<SetStateAction<GlobalSettings>>]>([
    {},
    noopSetGlobalSettings,
]);

export const MessageContext = createContext<ShowMessage>(noopShowMessage);

export const EditorContext = createContext<[EditorState, Dispatch<SetStateAction<EditorState>>, boolean, (state: EditorState) => void]>([
    { step: 0 },
    noopSetEditorState,
    true,
    noopSetEditorStateDelayed,
]);
