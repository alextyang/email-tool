"use server";

import { providerFetch } from "../provider-fetch";

import { isRemoteReadOnlyMode, isRemoteWriteMethod, warnRemoteMutationBlocked } from "@/config/remote-read-only";
import { readActiveCampaignResponse } from "./api-helpers";

type ActiveCampaignMethod = "GET" | "POST" | "PUT" | "DELETE";
type ActiveCampaignPayload = Record<string, unknown>;
type ActiveCampaignRenderableTemplate = ActiveCampaignEntity | string | null | undefined;

export interface ActiveCampaignEntity {
    id: string;
    [key: string]: unknown;
}

export interface ActiveCampaignResponse {
    id?: string;
    content?: unknown;
    success?: boolean;
    campaign?: ActiveCampaignEntity;
    message?: ActiveCampaignEntity;
    template?: ActiveCampaignRenderableTemplate;
    [key: string]: unknown;
}

export interface ActiveCampaignCampaignResponse {
    campaign: ActiveCampaignEntity;
    [key: string]: unknown;
}

export interface ActiveCampaignMessageResponse {
    message: ActiveCampaignEntity;
    [key: string]: unknown;
}

export interface ActiveCampaignTemplateResponse {
    template: ActiveCampaignEntity;
    [key: string]: unknown;
}

interface ActiveCampaignRequestSettings<TPayload = ActiveCampaignPayload> {
    method: ActiveCampaignMethod;
    params?: URLSearchParams;
    token?: string;
    payload?: TPayload;
}

export async function ac_fetch<TResponse>(url: string, settings: ActiveCampaignRequestSettings): Promise<TResponse> {
    if (isRemoteWriteMethod(settings.method) && isRemoteReadOnlyMode()) {
        warnRemoteMutationBlocked(`ActiveCampaign ${settings.method} ${url}`);
        return {
            success: false,
            error: "remote-read-only",
        } as TResponse;
    }

    if (!process.env.ACTIVECAMPAIGN_API_KEY && url.includes("centercentre")) {
        console.error("No API key found.");
    }

    const headers: { [key: string]: string } = {
        "content-type": "application/json",
        "accept": "application/json",
        "Api-Token": url.includes("centercentre") ? process.env.ACTIVECAMPAIGN_API_KEY ?? "" : "",
        "Authorization": url.includes("centercentre") ? "" : "Bearer " + settings.token,
    };

    const res = await providerFetch(url + (settings.params ?? ''), {
        method: settings.method,
        headers,
        body: settings.payload ? JSON.stringify(settings.payload) : undefined,
    });

    return readActiveCampaignResponse<TResponse>(res, settings.method === "DELETE");
}
export async function testActiveCampaignToken(token: string): Promise<ActiveCampaignResponse> {
    return await ac_fetch<ActiveCampaignResponse>("https://campaigns-backend.cluster.app-us1.com/campaigns", { method: 'GET', token });
}

export async function createEmptyCampaign(payload: { name: string, type?: string }): Promise<ActiveCampaignEntity> {
    payload = { ...payload, type: "single", };
    return await ac_fetch<ActiveCampaignEntity>("https://centercentre.api-us1.com/api/3/campaign", { method: 'POST', payload });
}

export async function editCampaignInternal(id: string, payload: ActiveCampaignPayload, token: string): Promise<ActiveCampaignEntity> {
    return await ac_fetch<ActiveCampaignEntity>("https://campaigns-backend.cluster.app-us1.com/campaigns/" + id + "/edit", { method: 'PUT', payload, token });
}

export async function getCampaign(id: string): Promise<ActiveCampaignCampaignResponse> {
    return await ac_fetch<ActiveCampaignCampaignResponse>("https://centercentre.api-us1.com/api/3/campaigns/" + id, { method: 'GET' });
}

export async function deleteCampaign(id: string, token: string): Promise<boolean> {
    if (!/^\d+$/.test(id)) return false;
    try {
        return (await ac_fetch<ActiveCampaignResponse>("https://campaigns-backend.cluster.app-us1.com/campaigns/" + id + '/delete', { method: 'DELETE', token })).success === true;
    } catch { return false; }
}

export async function sendCampaignTestEmail(payload: { campaignId: number | string, messageId: number | string, toEmail: string, subject: string }): Promise<ActiveCampaignResponse> {
    return await ac_fetch<ActiveCampaignResponse>("https://centercentre.activehosted.com/api/3/campaigns/test-send", { method: 'POST', payload });
}

export async function postTemplate(name: string, html: string): Promise<ActiveCampaignResponse> {
    const payload = { 'template': { name: name, "ed_version": "3", "content": `{"html":"${JSON.stringify(html).slice(1, -1)}"}`, } };
    return await ac_fetch<ActiveCampaignResponse>("https://centercentre.api-us1.com/api/3/templates", { method: 'POST', payload });
}

export async function deleteTemplate(id: string): Promise<boolean> {
    if (!/^\d+$/.test(id)) return false;
    try {
        return (await ac_fetch<ActiveCampaignResponse>("https://centercentre.api-us1.com/api/3/templates/" + id, { method: 'DELETE' })).success === true;
    } catch { return false; }
}

export async function getTemplate(id: string): Promise<ActiveCampaignResponse> {
    return await ac_fetch<ActiveCampaignResponse>("https://centercentre.api-us1.com/api/3/templates/" + id, { method: 'GET' });
}

export async function listTemplates(): Promise<ActiveCampaignResponse> {
    return await ac_fetch<ActiveCampaignResponse>("https://centercentre.api-us1.com/api/3/templates", { method: 'GET' });
}

export async function createCampaignMessage(campaignID: string, payload: { subject: string, fromEmail: string, replyToEmail: string, preHeader: string, fromName: string, editorVersion: number, html?: string, text?: string }, token: string): Promise<ActiveCampaignEntity> {
    return await ac_fetch<ActiveCampaignEntity>("https://campaigns-backend.cluster.app-us1.com/campaigns/" + campaignID + "/messages", { method: "POST", payload, token });
}

export async function populateCampaign(campaignID: string, messageID: string, templateID: string, token: string): Promise<ActiveCampaignResponse> {
    const url = "https://campaigns-backend.cluster.app-us1.com/campaigns/" + campaignID + "/messages/" + messageID + "/populate";
    const payload = { "baseTemplateId": templateID };
    return await ac_fetch<ActiveCampaignResponse>(url, { method: 'PUT', payload, token });
}

export async function editMessage(messageID: string, payload: ActiveCampaignPayload, token: string): Promise<ActiveCampaignEntity> {
    return await ac_fetch<ActiveCampaignEntity>("https://campaigns-backend.cluster.app-us1.com/messages/" + messageID, { method: 'PUT', payload, token });
}

export async function getMessage(id: string): Promise<ActiveCampaignMessageResponse> {
    return await ac_fetch<ActiveCampaignMessageResponse>("https://centercentre.api-us1.com/api/3/messages/" + id, { method: 'GET' });
}

export async function listMessages(): Promise<ActiveCampaignResponse> {
    return await ac_fetch<ActiveCampaignResponse>("https://centercentre.api-us1.com/api/3/messages", { method: 'GET' });
}
