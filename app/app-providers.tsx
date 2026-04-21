"use client";

import { MantineProvider } from "@mantine/core";
import { ReactNode } from "react";
import { EditorStateProvider } from "./context/editor-context";
import { MessageContextProvider } from "./context/modal-context";
import { SaveContextProvider } from "./context/save-context";
import { GlobalSettingsProvider } from "./context/settings-context";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GlobalSettingsProvider>
      <MantineProvider>
        <EditorStateProvider>
          <SaveContextProvider>
            <MessageContextProvider>{children}</MessageContextProvider>
          </SaveContextProvider>
        </EditorStateProvider>
      </MantineProvider>
    </GlobalSettingsProvider>
  );
}
