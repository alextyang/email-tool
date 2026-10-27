"use client";

import { compressText, decompressText } from "../values/compression";

type StorageKind = "local" | "session";
type BrowserStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

function getStorage(kind: StorageKind): BrowserStorage | undefined {
    if (typeof window === "undefined") return undefined;

    try {
        return kind === "local" ? window.localStorage : window.sessionStorage;
    } catch {
        return undefined;
    }
}

function writeCompressedString(kind: StorageKind, key: string, value: string) {
    getStorage(kind)?.setItem(key, compressText(value));
}

function readCompressedString(kind: StorageKind, key: string): string {
    const value = getStorage(kind)?.getItem(key);
    if (!value) return "";

    try {
        return decompressText(value);
    } catch {
        return "";
    }
}

function hasStoredString(kind: StorageKind, key: string): boolean {
    return getStorage(kind)?.getItem(key) !== null;
}

function readJsonValue<T>(kind: StorageKind, key: string, fallback: T): T {
    const value = readCompressedString(kind, key);
    if (!value) return fallback;

    try {
        return JSON.parse(value) as T;
    } catch {
        return fallback;
    }
}

function writeJsonValue<T>(kind: StorageKind, key: string, value: T) {
    writeCompressedString(kind, key, JSON.stringify(value));
}

export function saveStringToLocalStorage(key: string, value: string) {
    writeCompressedString("local", key, value);
}

export function loadStringFromLocalStorage(key: string) {
    return readCompressedString("local", key);
}

export function hasStringInLocalStorage(key: string) {
    return hasStoredString("local", key);
}

export function removeStringFromLocalStorage(key: string) {
    getStorage("local")?.removeItem(key);
}

export function saveJsonToLocalStorage<T>(key: string, value: T) {
    writeJsonValue("local", key, value);
}

export function loadJsonFromLocalStorage<T>(key: string, fallback: T): T {
    return readJsonValue("local", key, fallback);
}


export function saveStringToSessionStorage(key: string, value: string) {
    writeCompressedString("session", key, value);
}

export function loadStringFromSessionStorage(key: string) {
    return readCompressedString("session", key);
}

export function hasStringInSessionStorage(key: string) {
    return hasStoredString("session", key);
}

export function saveJsonToSessionStorage<T>(key: string, value: T) {
    writeJsonValue("session", key, value);
}

export function loadJsonFromSessionStorage<T>(key: string, fallback: T): T {
    return readJsonValue("session", key, fallback);
}

export function listKeysInLocalStorage() {
    const storage = getStorage("local");
    if (!storage) return [];

    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key) {
            keys.push(key);
        }
    }

    return keys;
}
